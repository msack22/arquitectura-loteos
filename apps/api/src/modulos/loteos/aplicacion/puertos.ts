import type { DatosLoteo, PresentacionLoteo, RegistroHistorial } from "@asociados/shared";
import type { Loteo, LoteGuardado } from "../dominio/lote.ts";

/** Lo que necesita el sitio público. */
export interface LectorLoteos {
  loteo(propiedadId: number): Promise<Loteo | null>;
}

/** Lo que necesita el panel. */
export interface EditorLoteos extends LectorLoteos {
  lote(propiedadId: number, loteId: string): Promise<LoteGuardado | null>;
  /**
   * Guarda el lote y su historial juntos, solo si nadie lo cambió desde que se leyó `antes`
   * (devuelve false si otra persona se adelantó).
   */
  guardarCambio(
    propiedadId: number,
    antes: LoteGuardado,
    despues: LoteGuardado,
    historial: RegistroHistorial[],
  ): Promise<boolean>;
  historial(propiedadId: number, loteId: string): Promise<RegistroHistorial[]>;
  /** Cambia solo la presentación del mapa. false si el loteo no tiene plano. */
  guardarPresentacion(propiedadId: number, presentacion: PresentacionLoteo): Promise<boolean>;
  /** Reemplaza el plano completo en una sola operación. La presentación de un loteo que ya existe no cambia. */
  importar(propiedadId: number, datos: DatosLoteo, guardar: LoteGuardado[], borrar: string[]): Promise<void>;
}

/** Puerto hacia el módulo de propiedades: un loteo cuelga de una propiedad de tipo loteo. */
export interface ConsultaPropiedades {
  esLoteo(propiedadId: number): Promise<boolean>;
}

/** Puerto hacia los archivos: para no aceptar un video que no se subió. */
export interface ConsultaVideos {
  existe(nombre: string): Promise<boolean>;
}
