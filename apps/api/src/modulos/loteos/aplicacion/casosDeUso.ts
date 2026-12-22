import {
  PRESENTACION_POR_DEFECTO,
  ROLES_COMERCIALES,
  type CambioLote,
  type LoteoGeoJSON,
  type LoteoPanel,
  type LotePanel,
  type PresentacionLoteo,
  type RegistroHistorial,
  type ResultadoImportacion,
  type UsuarioSesion,
} from "@asociados/shared";
import { ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { aplicarCambio, estadoVigente, planificarImportacion, type LoteGuardado } from "../dominio/lote.ts";
import type { ConsultaPropiedades, ConsultaVideos, EditorLoteos, LectorLoteos } from "./puertos.ts";

function sinGeometria(lote: LoteGuardado): LotePanel {
  const { anillos, ...resto } = lote;
  void anillos;
  return resto;
}
const loteoInexistente = () => noEncontrado("Ese loteo no tiene plano cargado.");

/** GeoJSON público del loteo (lo que dibuja el mapa). No muestra vencimientos de reservas. */
export class ObtenerLoteoPublico {
  constructor(
    private readonly lector: LectorLoteos,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(propiedadId: number): Promise<LoteoGeoJSON> {
    const loteo = await this.lector.loteo(propiedadId);
    if (!loteo) throw loteoInexistente();
    const hoy = fechaEnArgentina(this.reloj.ahora());
    return {
      type: "FeatureCollection",
      loteo: loteo.datos,
      features: loteo.lotes.map((guardado) => {
        const { anillos, reserva_vence_el, ...properties } = estadoVigente(guardado, hoy);
        void reserva_vence_el; // el vencimiento de una reserva es dato interno
        return { type: "Feature", geometry: { type: "Polygon", coordinates: anillos }, properties };
      }),
    };
  }
}

export class ObtenerLoteoPanel {
  constructor(
    private readonly lector: LectorLoteos,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(actor: UsuarioSesion | null, propiedadId: number): Promise<LoteoPanel> {
    exigirRol(actor, ROLES_COMERCIALES);
    const loteo = await this.lector.loteo(propiedadId);
    if (!loteo) throw loteoInexistente();
    const hoy = fechaEnArgentina(this.reloj.ahora());
    return {
      propiedad_id: propiedadId,
      loteo: loteo.datos,
      lotes: loteo.lotes.map((l) => sinGeometria(estadoVigente(l, hoy))),
    };
  }
}

export class CambiarLote {
  constructor(
    private readonly editor: EditorLoteos,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    actor: UsuarioSesion | null,
    propiedadId: number,
    loteId: string,
    cambio: CambioLote,
  ): Promise<LotePanel> {
    const usuario = exigirRol(actor, ROLES_COMERCIALES);
    const guardado = await this.editor.lote(propiedadId, loteId);
    if (!guardado) throw noEncontrado("Ese lote no existe.");
    const ahora = this.reloj.ahora();
    const { lote, diferencias } = aplicarCambio(guardado, cambio, {
      hoy: fechaEnArgentina(ahora),
      esAdmin: usuario.rol === "admin",
    });
    if (diferencias.length === 0) return sinGeometria(lote);
    const fecha = ahora.toISOString();
    const historial: RegistroHistorial[] = diferencias.map((d) => ({ ...d, fecha, usuario: usuario.nombre }));
    if (!(await this.editor.guardarCambio(propiedadId, guardado, lote, historial))) {
      throw new ErrorDeDominio(
        "Otra persona cambió este lote recién. Recargá y probá de nuevo.",
        "conflicto",
        409,
      );
    }
    return sinGeometria(lote);
  }
}

export class VerHistorialLote {
  constructor(private readonly editor: EditorLoteos) {}

  async ejecutar(actor: UsuarioSesion | null, propiedadId: number, loteId: string) {
    exigirRol(actor, ROLES_COMERCIALES);
    if (!(await this.editor.lote(propiedadId, loteId))) throw noEncontrado("Ese lote no existe.");
    return this.editor.historial(propiedadId, loteId);
  }
}

/** Carga o actualiza el plano de un loteo desde el GeoJSON exportado de QGIS (ver docs/MAPA-3D.md). */
export class ImportarPlano {
  constructor(
    private readonly editor: EditorLoteos,
    private readonly propiedades: ConsultaPropiedades,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(
    actor: UsuarioSesion | null,
    propiedadId: number,
    archivo: LoteoGeoJSON,
  ): Promise<ResultadoImportacion> {
    exigirRol(actor, ROLES_COMERCIALES);
    if (!(await this.propiedades.esLoteo(propiedadId))) {
      throw noEncontrado("Esa propiedad no existe o no es un loteo.");
    }
    const anterior = await this.editor.loteo(propiedadId);
    const existentes = anterior?.lotes ?? [];
    const plan = planificarImportacion(existentes, archivo.features, fechaEnArgentina(this.reloj.ahora()));
    // La presentación (video) se elige en el panel, nunca desde el archivo del plano.
    const datos = {
      ...archivo.loteo,
      presentacion: anterior?.datos.presentacion ?? PRESENTACION_POR_DEFECTO,
    };
    await this.editor.importar(propiedadId, datos, plan.guardar, plan.borrar);
    return plan.resultado;
  }
}

/** Elige cómo se presenta el mapa en la ficha (solo mapa, video y mapa, o solo video). */
export class GuardarPresentacionLoteo {
  constructor(
    private readonly editor: EditorLoteos,
    private readonly videos: ConsultaVideos,
  ) {}

  async ejecutar(
    actor: UsuarioSesion | null,
    propiedadId: number,
    presentacion: PresentacionLoteo,
  ): Promise<PresentacionLoteo> {
    exigirRol(actor, ROLES_COMERCIALES);
    const nombre = presentacion.video?.split("/").at(-1);
    if (nombre && !(await this.videos.existe(nombre))) {
      throw new ErrorDeDominio("Ese video no está subido. Subilo de nuevo.", "video_inexistente", 422);
    }
    if (!(await this.editor.guardarPresentacion(propiedadId, presentacion))) throw loteoInexistente();
    return presentacion;
  }
}
