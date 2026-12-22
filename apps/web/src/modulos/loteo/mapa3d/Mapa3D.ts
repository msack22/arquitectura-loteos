import type { DatosLoteo, LoteGeoJSON } from "@asociados/shared";
import type {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cesium3DTileset,
  ColorMaterialProperty,
  Entity,
  ScreenSpaceCameraController,
  ScreenSpaceEventHandler,
  Viewer,
} from "cesium";
import { COLOR_ESTADO } from "../colores";
import { formatearPrecio, formatearSuperficie } from "../formato";
import { anilloAbierto, centroide, extension, radioEnMetros } from "../geometria";
import { cargarCesium, type Cesium } from "./cargarCesium";

export interface EventosMapa {
  /** El puntero entra o sale de un lote. `x`, `y` en píxeles dentro del mapa. */
  alPasar(id: string | null, x: number, y: number): void;
  /** Clic sobre un lote, o sobre otra cosa (`null`). */
  alElegir(id: string | null): void;
  /** Clic sobre el pin de una foto 360°. */
  alElegirPanorama(id: string): void;
}

export interface OpcionesMapa {
  clave: string;
  loteo: DatosLoteo;
  lotes: readonly LoteGeoJSON[];
  eventos: EventosMapa;
  /** Si devuelve true, se aborta sin pedir el mapa a Google (evita sesiones pagas de más). */
  cancelado: () => boolean;
}

// Relleno suave y borde blanco fino, como en los recorridos de loteos con dron.
const ALFA_NORMAL = 0.32;
const ALFA_RESALTADO = 0.6;
const ALFA_ELEGIDO = 0.8;
const BORDE_NORMAL = 1.5;
const BORDE_RESALTADO = 2.5;
const BORDE_ELEGIDO = 3.5;
/**
 * Comienzo: la cámara arranca cerca del loteo (pocas fotos que pedir a Google) y espera tapada a que la imagen esté
 * nítida; recién ahí se muestra y llega al loteo como un dron. Antes arrancaba con la ciudad entera y tardaba ~12 s.
 */
// La partida necesita casi las mismas fotos que la vista general: llegan una sola vez y la llegada se ve nítida.
const ALEJAMIENTO_INICIO = 3.6; // veces el radio del loteo
const RUMBO_INICIO_GRADOS = -35;
const INCLINACION_INICIO_GRADOS = -42;
/** Se destapa cuando quedan pocas fotos por llegar (las del horizonte siguen refinando) o al máximo de espera. */
const ESPERA_MINIMA_MS = 1200;
const ESPERA_MAXIMA_MS = 5000;
const FOTOS_PENDIENTES_ACEPTABLES = 12;
const ESPERA_TIPICA_MS = 4000;
const DURACION_LLEGADA_S = 4.5;
/** Vista general: la de "Ver todo el loteo", donde queda girando. */
const RUMBO_GENERAL_GRADOS = 20;
const INCLINACION_GENERAL_GRADOS = -33;
const ALEJAMIENTO_GENERAL = 3;
const ALTURA_MAXIMA_VUELO_M = 5500;
/** Giro lento alrededor del loteo mientras nadie toca el mapa. */
const GIRO_GRADOS_POR_S = 1.6;
/** Altura de la cámara en "Ver desde el lote": como un dron bajo, por encima de árboles y techos. */
const ALTURA_DESDE_LOTE_M = 18;
const PREFIJO_PANORAMA = "panorama:";

/**
 * Fachada sobre Cesium + Google Photorealistic 3D Tiles. Es lo único del sitio que conoce Cesium:
 * cambiar de proveedor 3D es reemplazar esta clase.
 */
export class Mapa3D {
  private resaltado: string | null = null;
  private elegido: string | null = null;
  private pendienteMovimiento: Cartesian2 | null = null;
  private cuadro = 0;
  private girando = false;
  private ultimoTic = 0;
  private esperaBajada = 0;
  private llegada = 0;
  private etiqueta: Entity | null = null;
  private desdeLote = false;
  private mirarOriginal: ScreenSpaceCameraController["lookEventTypes"] | undefined;

  private constructor(
    private readonly C: Cesium,
    private readonly viewer: Viewer,
    private readonly manejador: ScreenSpaceEventHandler,
    private readonly entidades: ReadonlyMap<string, Entity>,
    private readonly lotes: ReadonlyMap<string, LoteGeoJSON>,
    private readonly loteo: DatosLoteo,
    private readonly esferaLoteo: BoundingSphere,
    private readonly eventos: EventosMapa,
    private readonly tileset: Cesium3DTileset,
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
      msaaSamples: 4, // bordes de los lotes sin serrucho
    });
    let tileset: Cesium3DTileset;
    try {
      // Sin geocodificador: cumple la condición de Google de no usar otro geocodificador con estos mosaicos.
      tileset = await C.createGooglePhotorealistic3DTileset(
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

    Mapa3D.suavizar(C, viewer);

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
          width: BORDE_NORMAL,
          material: C.Color.WHITE.withAlpha(0.9),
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

    Mapa3D.marcador(C, viewer, esferaLoteo.center, o.loteo.nombre);
    Mapa3D.pinesPanorama(C, viewer, o.loteo);

    const manejador = new C.ScreenSpaceEventHandler(viewer.scene.canvas);
    const mapa = new Mapa3D(C, viewer, manejador, entidades, lotes, o.loteo, esferaLoteo, o.eventos, tileset);
    mapa.escuchar();
    return mapa;
  }

  /** Ajustes para que el recorrido se sienta fluido: antialiasing, inercia más larga y límites de zoom. */
  private static suavizar(C: Cesium, viewer: Viewer) {
    viewer.scene.postProcessStages.fxaa.enabled = true;
    const control = viewer.scene.screenSpaceCameraController;
    control.inertiaSpin = 0.93;
    control.inertiaTranslate = 0.93;
    control.inertiaZoom = 0.85;
    control.minimumZoomDistance = 30;
    control.maximumZoomDistance = 12_000;
    viewer.scene.fog.enabled = true;
    viewer.scene.highDynamicRange = false;
    viewer.scene.backgroundColor = C.Color.fromCssColorString("#0d1b2a");
  }

  /** Un pin "360°" por cada foto panorámica del loteo; al tocarlo se abre la foto. */
  private static pinesPanorama(C: Cesium, viewer: Viewer, loteo: DatosLoteo) {
    for (const p of loteo.panoramas) {
      viewer.entities.add({
        id: PREFIJO_PANORAMA + p.id,
        position: C.Cartesian3.fromDegrees(p.lon, p.lat, loteo.altura_referencia_m + 6),
        point: {
          pixelSize: 12,
          color: C.Color.WHITE,
          outlineColor: C.Color.fromCssColorString("#8a020a"),
          outlineWidth: 3,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, 2500),
        },
        label: {
          text: "360°",
          font: "700 11px Montserrat, sans-serif",
          fillColor: C.Color.WHITE,
          showBackground: true,
          backgroundColor: C.Color.fromCssColorString("#8a020a").withAlpha(0.92),
          backgroundPadding: new C.Cartesian2(6, 4),
          pixelOffset: new C.Cartesian2(0, -20),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, 2500),
        },
      });
    }
  }

  /** Pin con el nombre del loteo, visible desde lejos y oculto al llegar a los lotes. */
  private static marcador(C: Cesium, viewer: Viewer, centro: Cartesian3, nombre: string) {
    const lejos = new C.DistanceDisplayCondition(900, Number.POSITIVE_INFINITY);
    viewer.entities.add({
      position: centro,
      point: {
        pixelSize: 14,
        color: C.Color.fromCssColorString("#8a020a"),
        outlineColor: C.Color.WHITE,
        outlineWidth: 3,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: lejos,
      },
      label: {
        text: nombre.toUpperCase(),
        font: "600 13px Montserrat, sans-serif",
        fillColor: C.Color.WHITE,
        showBackground: true,
        backgroundColor: C.Color.fromCssColorString("#242424").withAlpha(0.85),
        backgroundPadding: new C.Cartesian2(10, 6),
        pixelOffset: new C.Cartesian2(0, -26),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        distanceDisplayCondition: lejos,
      },
    });
  }

  /**
   * Pone la cámara en el punto de partida y espera a que Google entregue las fotos de esa vista (o un máximo de
   * tiempo). `alProgreso` va de 0 a 1 según cuántas fotos faltan. Mientras tanto el sitio muestra la pantalla de carga.
   */
  prepararInicio(alProgreso: (avance: number) => void = () => {}): Promise<void> {
    const { C } = this;
    const quieto = sinMovimiento();
    this.viewer.camera.flyToBoundingSphere(this.esferaLoteo, {
      duration: 0,
      offset: quieto
        ? this.vistaGeneral()
        : new C.HeadingPitchRange(
            C.Math.toRadians(RUMBO_INICIO_GRADOS),
            C.Math.toRadians(INCLINACION_INICIO_GRADOS),
            this.esferaLoteo.radius * ALEJAMIENTO_INICIO,
          ),
    });
    // Mientras espera, dibuja de corrido (sin esperar pedidos de redibujo) para que las fotos se pidan sin pausas.
    this.viewer.scene.requestRenderMode = false;
    const terminar = () => {
      if (!this.viewer.isDestroyed()) this.viewer.scene.requestRenderMode = true;
    };
    return new Promise((resolver) => {
      const inicio = performance.now();
      let faltan = Number.POSITIVE_INFINITY;
      const quitar = this.tileset.loadProgress.addEventListener((pendientes: number, procesando: number) => {
        faltan = pendientes + procesando;
      });
      const revisar = () => {
        if (this.viewer.isDestroyed()) return resolver();
        const pasado = performance.now() - inicio;
        const casiLista = this.tileset.tilesLoaded || faltan <= FOTOS_PENDIENTES_ACEPTABLES;
        if ((casiLista && pasado > ESPERA_MINIMA_MS) || pasado > ESPERA_MAXIMA_MS) {
          quitar();
          terminar();
          alProgreso(1);
          resolver();
        } else {
          alProgreso(Math.min(0.92, pasado / ESPERA_TIPICA_MS));
          this.esperaBajada = window.setTimeout(revisar, 120);
        }
      };
      this.esperaBajada = window.setTimeout(revisar, 150);
    });
  }

  /**
   * Desde el punto de partida, un giro lento tipo dron alrededor del loteo hasta la vista general, y queda girando.
   * Es un giro (no un vuelo con arco): la cámara no sube, así casi no hay que pedir fotos nuevas en el camino.
   */
  animacionInicial() {
    if (sinMovimiento()) return;
    const { C } = this;
    const centro = this.esferaLoteo.center;
    const desde = {
      rumbo: C.Math.toRadians(RUMBO_INICIO_GRADOS),
      inclinacion: C.Math.toRadians(INCLINACION_INICIO_GRADOS),
      distancia: this.esferaLoteo.radius * ALEJAMIENTO_INICIO,
    };
    const hasta = this.vistaGeneral();
    const inicio = performance.now();
    this.viewer.scene.requestRenderMode = false;
    const paso = () => {
      if (this.viewer.isDestroyed()) return;
      const t = Math.min(1, (performance.now() - inicio) / (DURACION_LLEGADA_S * 1000));
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // suave al salir y al llegar
      this.viewer.camera.lookAt(
        centro,
        new C.HeadingPitchRange(
          desde.rumbo + (hasta.heading - desde.rumbo) * e,
          desde.inclinacion + (hasta.pitch - desde.inclinacion) * e,
          desde.distancia + (hasta.range - desde.distancia) * e,
        ),
      );
      if (t < 1) this.llegada = requestAnimationFrame(paso);
      else this.terminarLlegada(true);
    };
    this.llegada = requestAnimationFrame(paso);
  }

  /** Suelta la cámara del giro de llegada (al terminar o si la persona toma el control). */
  private terminarLlegada(completa: boolean) {
    if (!this.llegada) return;
    cancelAnimationFrame(this.llegada);
    this.llegada = 0;
    if (this.viewer.isDestroyed()) return;
    this.viewer.camera.lookAtTransform(this.C.Matrix4.IDENTITY);
    this.viewer.scene.requestRenderMode = true;
    if (completa) this.girar();
  }

  verTodo(duracion = 2.2) {
    this.terminarLlegada(false);
    this.detenerGiro();
    this.viewer.camera.flyToBoundingSphere(this.esferaLoteo, {
      duration: duracion,
      offset: this.vistaGeneral(),
      maximumHeight: ALTURA_MAXIMA_VUELO_M,
      easingFunction: this.C.EasingFunction.CUBIC_IN_OUT,
      complete: () => this.girar(),
    });
  }

  private vistaGeneral() {
    const { C } = this;
    return new C.HeadingPitchRange(
      C.Math.toRadians(RUMBO_GENERAL_GRADOS),
      C.Math.toRadians(INCLINACION_GENERAL_GRADOS),
      this.esferaLoteo.radius * ALEJAMIENTO_GENERAL,
    );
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
    this.terminarLlegada(false);
    this.detenerGiro();
    this.viewer.camera.flyToBoundingSphere(esfera, {
      duration: sinMovimiento() ? 0 : 2,
      offset: new C.HeadingPitchRange(this.viewer.camera.heading, C.Math.toRadians(-42), 150),
      easingFunction: C.EasingFunction.CUBIC_IN_OUT,
    });
  }

  /**
   * Pone la cámara sobre el lote, a altura de dron bajo, mirando hacia el centro del loteo. Mientras dure, arrastrar
   * gira la mirada en el lugar (como en una foto 360) en vez de mover el mapa.
   */
  vistaDesdeLote(id: string) {
    const lote = this.lotes.get(id);
    if (!lote) return;
    const { C } = this;
    clearTimeout(this.esperaBajada);
    this.terminarLlegada(false);
    this.detenerGiro();
    const [lon, lat] = centroide(lote);
    const centro = C.Cartographic.fromCartesian(this.esferaLoteo.center);
    const hacia = Math.atan2(
      (C.Math.toDegrees(centro.longitude) - lon) * Math.cos(C.Math.toRadians(lat)),
      C.Math.toDegrees(centro.latitude) - lat,
    );
    // Si el lote está en el centro, se mantiene el rumbo actual.
    const rumbo = Number.isFinite(hacia) && hacia !== 0 ? hacia : this.viewer.camera.heading;
    this.modoMirar(true);
    this.viewer.camera.flyTo({
      destination: C.Cartesian3.fromDegrees(lon, lat, this.loteo.altura_referencia_m + ALTURA_DESDE_LOTE_M),
      orientation: { heading: rumbo, pitch: C.Math.toRadians(-14), roll: 0 },
      duration: sinMovimiento() ? 0 : 2.5,
      easingFunction: C.EasingFunction.CUBIC_IN_OUT,
    });
  }

  /** Sale de "Ver desde el lote" y vuelve a una vista oblicua del lote. */
  salirDeVistaDesdeLote(id: string | null) {
    if (!this.desdeLote) return;
    this.modoMirar(false);
    if (id) this.volarALote(id);
    else this.verTodo();
  }

  private modoMirar(activo: boolean) {
    const { C } = this;
    const control = this.viewer.scene.screenSpaceCameraController;
    this.desdeLote = activo;
    control.enableRotate = !activo;
    control.enableTranslate = !activo;
    control.enableZoom = !activo;
    control.enableTilt = !activo;
    control.enableLook = true;
    this.mirarOriginal ??= control.lookEventTypes;
    control.lookEventTypes = activo
      ? [C.CameraEventType.LEFT_DRAG, C.CameraEventType.RIGHT_DRAG]
      : this.mirarOriginal;
  }

  elegir(id: string | null) {
    const anterior = this.elegido;
    this.elegido = id;
    this.pintar(anterior);
    this.pintar(id);
    this.rotular();
  }

  /** Después de volver a mostrar el contenedor (estaba oculto), ajusta el tamaño y redibuja. */
  redibujar() {
    if (this.viewer.isDestroyed()) return;
    this.viewer.resize();
    this.viewer.scene.requestRender();
  }

  destruir() {
    cancelAnimationFrame(this.cuadro);
    cancelAnimationFrame(this.llegada);
    clearTimeout(this.esperaBajada);
    this.detenerGiro();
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
      const entidad = this.entidadEn(c.position);
      const panorama = Mapa3D.panorama(entidad);
      if (panorama) this.eventos.alElegirPanorama(panorama);
      else if (!this.desdeLote) this.eventos.alElegir(this.lote(entidad));
    }, C.ScreenSpaceEventType.LEFT_CLICK);

    // Cualquier gesto de la persona corta el giro automático y la bajada inicial.
    const tomarControl = () => {
      clearTimeout(this.esperaBajada);
      this.terminarLlegada(false);
      this.detenerGiro();
    };
    for (const tipo of [
      C.ScreenSpaceEventType.LEFT_DOWN,
      C.ScreenSpaceEventType.RIGHT_DOWN,
      C.ScreenSpaceEventType.MIDDLE_DOWN,
      C.ScreenSpaceEventType.WHEEL,
      C.ScreenSpaceEventType.PINCH_START,
    ]) {
      this.manejador.setInputAction(tomarControl, tipo);
    }
    this.viewer.clock.onTick.addEventListener(this.alTic);
  }

  private girar() {
    if (sinMovimiento() || this.viewer.isDestroyed()) return;
    this.girando = true;
    this.ultimoTic = performance.now();
  }

  private detenerGiro() {
    this.girando = false;
  }

  /** Gira la cámara alrededor de la vertical del centro del loteo. */
  private readonly alTic = () => {
    if (!this.girando || this.viewer.isDestroyed()) return;
    const { C } = this;
    const ahora = performance.now();
    const segundos = Math.min((ahora - this.ultimoTic) / 1000, 0.1);
    this.ultimoTic = ahora;
    const eje = C.Cartesian3.normalize(this.esferaLoteo.center, new C.Cartesian3());
    this.viewer.camera.rotate(eje, C.Math.toRadians(GIRO_GRADOS_POR_S * segundos));
  };

  private procesarMovimiento() {
    const posicion = this.pendienteMovimiento;
    this.pendienteMovimiento = null;
    if (!posicion || this.viewer.isDestroyed()) return;
    const entidad = this.entidadEn(posicion);
    const id = this.desdeLote ? null : this.lote(entidad);
    if (id !== this.resaltado) {
      const anterior = this.resaltado;
      this.resaltado = id;
      this.pintar(anterior);
      this.pintar(id);
      this.rotular();
    }
    const mano = id !== null || Mapa3D.panorama(entidad) !== null;
    this.viewer.scene.canvas.style.cursor = mano ? "pointer" : this.desdeLote ? "grab" : "";
    this.eventos.alPasar(id, posicion.x, posicion.y);
  }

  /** Id de la entidad bajo el puntero (lote o pin), con un solo pick. */
  private entidadEn(posicion: Cartesian2): string | null {
    const elegido: unknown = this.viewer.scene.pick(posicion);
    const entidad = (elegido as { id?: unknown } | undefined)?.id;
    return entidad instanceof this.C.Entity ? entidad.id : null;
  }

  private static panorama(entidad: string | null): string | null {
    return entidad?.startsWith(PREFIJO_PANORAMA) ? entidad.slice(PREFIJO_PANORAMA.length) : null;
  }

  private lote(entidad: string | null): string | null {
    return entidad !== null && this.lotes.has(entidad) ? entidad : null;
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
    const borde =
      id === this.elegido ? BORDE_ELEGIDO : id === this.resaltado ? BORDE_RESALTADO : BORDE_NORMAL;
    entidad.polyline.width = new C.ConstantProperty(borde);
    this.viewer.scene.requestRender();
  }

  /** Rótulo fijo sobre el lote resaltado (o el elegido): número, superficie y precio. */
  private rotular() {
    const { C } = this;
    const id = this.resaltado ?? this.elegido;
    const lote = id ? this.lotes.get(id) : undefined;
    if (!lote) {
      if (this.etiqueta) this.etiqueta.show = false;
      this.viewer.scene.requestRender();
      return;
    }
    const [lon, lat] = centroide(lote);
    const p = lote.properties;
    const posicion = C.Cartesian3.fromDegrees(lon, lat, this.loteo.altura_referencia_m + 4);
    const texto = `${p.id}\n${formatearSuperficie(p.superficie_m2)} · ${formatearPrecio(p.precio_usd)}`;
    if (!this.etiqueta) {
      this.etiqueta = this.viewer.entities.add({
        position: posicion,
        label: {
          text: texto,
          font: "600 13px Montserrat, sans-serif",
          fillColor: C.Color.WHITE,
          showBackground: true,
          backgroundColor: C.Color.fromCssColorString("#242424").withAlpha(0.88),
          backgroundPadding: new C.Cartesian2(10, 7),
          verticalOrigin: C.VerticalOrigin.BOTTOM,
          pixelOffset: new C.Cartesian2(0, -8),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });
    } else {
      this.etiqueta.position = new C.ConstantPositionProperty(posicion);
      if (this.etiqueta.label) this.etiqueta.label.text = new C.ConstantProperty(texto);
      this.etiqueta.show = true;
    }
    this.viewer.scene.requestRender();
  }
}

function sinMovimiento() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
