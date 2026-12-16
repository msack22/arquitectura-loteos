import type { DatosLoteo, LoteGeoJSON } from "@asociados/shared";
import type {
  BoundingSphere,
  Cartesian2,
  ColorMaterialProperty,
  Entity,
  ScreenSpaceEventHandler,
  Viewer,
} from "cesium";
import { COLOR_ESTADO } from "../colores";
import { anilloAbierto, centroide, extension, radioEnMetros } from "../geometria";
import { cargarCesium, type Cesium } from "./cargarCesium";

export interface EventosMapa {
  /** El puntero entra o sale de un lote. `x`, `y` en píxeles dentro del mapa. */
  alPasar(id: string | null, x: number, y: number): void;
  /** Clic sobre un lote, o sobre otra cosa (`null`). */
  alElegir(id: string | null): void;
}

export interface OpcionesMapa {
  clave: string;
  loteo: DatosLoteo;
  lotes: readonly LoteGeoJSON[];
  eventos: EventosMapa;
  /** Si devuelve true, se aborta sin pedir el mapa a Google (evita sesiones pagas de más). */
  cancelado: () => boolean;
}

const ALFA_NORMAL = 0.45;
const ALFA_RESALTADO = 0.75;
const ALFA_ELEGIDO = 0.9;
const DURACION_INICIAL_S = 7;

/**
 * Fachada sobre Cesium + Google Photorealistic 3D Tiles. Es lo único del sitio que conoce Cesium:
 * cambiar de proveedor 3D es reemplazar esta clase.
 */
export class Mapa3D {
  private resaltado: string | null = null;
  private elegido: string | null = null;
  private pendienteMovimiento: Cartesian2 | null = null;
  private cuadro = 0;

  private constructor(
    private readonly C: Cesium,
    private readonly viewer: Viewer,
    private readonly manejador: ScreenSpaceEventHandler,
    private readonly entidades: ReadonlyMap<string, Entity>,
    private readonly lotes: ReadonlyMap<string, LoteGeoJSON>,
    private readonly loteo: DatosLoteo,
    private readonly esferaLoteo: BoundingSphere,
    private readonly eventos: EventosMapa,
  ) {}

  /** Devuelve null si se canceló antes de terminar (por ejemplo, la persona salió de la página). */
  static async crear(contenedor: HTMLElement, o: OpcionesMapa): Promise<Mapa3D | null> {
    const C = await cargarCesium();
    if (o.cancelado()) return null;

    const viewer = new C.Viewer(contenedor, {
      globe: false,
      baseLayer: false,
      geocoder: false,
      baseLayerPicker: false,
      skyAtmosphere: new C.SkyAtmosphere(),
      animation: false,
      timeline: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
    });
    try {
      // Sin geocodificador: cumple la condición de Google de no usar otro geocodificador con estos mosaicos.
      const tileset = await C.createGooglePhotorealistic3DTileset(
        { key: o.clave, onlyUsingWithGoogleGeocoder: true },
        { showCreditsOnScreen: true },
      );
      if (o.cancelado()) {
        viewer.destroy();
        return null;
      }
      viewer.scene.primitives.add(tileset);
    } catch (error) {
      viewer.destroy();
      throw error;
    }

    const entidades = new Map<string, Entity>();
    const lotes = new Map<string, LoteGeoJSON>();
    for (const lote of o.lotes) {
      const plano = anilloAbierto(lote).flat();
      const color = C.Color.fromCssColorString(COLOR_ESTADO[lote.properties.estado]);
      const entidad = viewer.entities.add({
        id: lote.properties.id,
        polygon: {
          hierarchy: new C.PolygonHierarchy(C.Cartesian3.fromDegreesArray(plano)),
          material: new C.ColorMaterialProperty(color.withAlpha(ALFA_NORMAL)),
          classificationType: C.ClassificationType.CESIUM_3D_TILE,
        },
        polyline: {
          positions: C.Cartesian3.fromDegreesArray([...plano, ...plano.slice(0, 2)]),
          width: 2,
          material: C.Color.WHITE,
          clampToGround: true,
          classificationType: C.ClassificationType.CESIUM_3D_TILE,
        },
      });
      entidades.set(lote.properties.id, entidad);
      lotes.set(lote.properties.id, lote);
    }

    const ext = extension(o.lotes);
    const esferaLoteo = new C.BoundingSphere(
      C.Cartesian3.fromDegrees(
        (ext.oeste + ext.este) / 2,
        (ext.sur + ext.norte) / 2,
        o.loteo.altura_referencia_m,
      ),
      radioEnMetros(ext),
    );

    const manejador = new C.ScreenSpaceEventHandler(viewer.scene.canvas);
    const mapa = new Mapa3D(C, viewer, manejador, entidades, lotes, o.loteo, esferaLoteo, o.eventos);
    mapa.escuchar();
    return mapa;
  }

  /** Bajada de 6–8 s desde una vista satelital hasta una toma oblicua tipo dron. */
  animacionInicial() {
    const { C } = this;
    const centro = C.Cartographic.fromCartesian(this.esferaLoteo.center);
    this.viewer.camera.setView({
      destination: C.Cartesian3.fromRadians(centro.longitude, centro.latitude, centro.height + 2500),
      orientation: { heading: 0, pitch: -C.Math.PI_OVER_TWO, roll: 0 },
    });
    this.verTodo(sinMovimiento() ? 0 : DURACION_INICIAL_S);
  }

  verTodo(duracion = 2) {
    const { C } = this;
    this.viewer.camera.flyToBoundingSphere(this.esferaLoteo, {
      duration: duracion,
      offset: new C.HeadingPitchRange(
        C.Math.toRadians(25),
        C.Math.toRadians(-32),
        this.esferaLoteo.radius * 4,
      ),
      easingFunction: C.EasingFunction.QUADRATIC_IN_OUT,
    });
  }

  volarALote(id: string) {
    const lote = this.lotes.get(id);
    if (!lote) return;
    const { C } = this;
    const [lon, lat] = centroide(lote);
    const esfera = new C.BoundingSphere(
      C.Cartesian3.fromDegrees(lon, lat, this.loteo.altura_referencia_m),
      25,
    );
    this.viewer.camera.flyToBoundingSphere(esfera, {
      duration: sinMovimiento() ? 0 : 1.8,
      offset: new C.HeadingPitchRange(this.viewer.camera.heading, C.Math.toRadians(-40), 140),
    });
  }

  elegir(id: string | null) {
    const anterior = this.elegido;
    this.elegido = id;
    this.pintar(anterior);
    this.pintar(id);
  }

  /** Después de volver a mostrar el contenedor (estaba oculto), ajusta el tamaño y redibuja. */
  redibujar() {
    if (this.viewer.isDestroyed()) return;
    this.viewer.resize();
    this.viewer.scene.requestRender();
  }

  destruir() {
    cancelAnimationFrame(this.cuadro);
    if (!this.manejador.isDestroyed()) this.manejador.destroy();
    if (!this.viewer.isDestroyed()) this.viewer.destroy();
  }

  private escuchar() {
    const { C } = this;
    this.manejador.setInputAction((m: ScreenSpaceEventHandler.MotionEvent) => {
      // Un pick por cuadro como máximo: el movimiento del mouse dispara muchos eventos.
      const primero = this.pendienteMovimiento === null;
      this.pendienteMovimiento = C.Cartesian2.clone(m.endPosition);
      if (primero) this.cuadro = requestAnimationFrame(() => this.procesarMovimiento());
    }, C.ScreenSpaceEventType.MOUSE_MOVE);

    this.manejador.setInputAction((c: ScreenSpaceEventHandler.PositionedEvent) => {
      this.eventos.alElegir(this.loteEn(c.position));
    }, C.ScreenSpaceEventType.LEFT_CLICK);
  }

  private procesarMovimiento() {
    const posicion = this.pendienteMovimiento;
    this.pendienteMovimiento = null;
    if (!posicion || this.viewer.isDestroyed()) return;
    const id = this.loteEn(posicion);
    if (id !== this.resaltado) {
      const anterior = this.resaltado;
      this.resaltado = id;
      this.pintar(anterior);
      this.pintar(id);
      this.viewer.scene.canvas.style.cursor = id ? "pointer" : "";
    }
    this.eventos.alPasar(id, posicion.x, posicion.y);
  }

  private loteEn(posicion: Cartesian2): string | null {
    const elegido: unknown = this.viewer.scene.pick(posicion);
    const entidad = (elegido as { id?: unknown } | undefined)?.id;
    return entidad instanceof this.C.Entity && this.lotes.has(entidad.id) ? entidad.id : null;
  }

  private pintar(id: string | null) {
    if (!id) return;
    const entidad = this.entidades.get(id);
    const lote = this.lotes.get(id);
    if (!entidad?.polygon || !entidad.polyline || !lote) return;
    const { C } = this;
    const alfa = id === this.elegido ? ALFA_ELEGIDO : id === this.resaltado ? ALFA_RESALTADO : ALFA_NORMAL;
    const color = C.Color.fromCssColorString(COLOR_ESTADO[lote.properties.estado]).withAlpha(alfa);
    (entidad.polygon.material as ColorMaterialProperty).color = new C.ConstantProperty(color);
    entidad.polyline.width = new C.ConstantProperty(id === this.elegido ? 4 : 2);
    this.viewer.scene.requestRender();
  }
}

function sinMovimiento() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
