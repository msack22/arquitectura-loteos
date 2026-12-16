import type { DatosLoteo, RegistroHistorial } from "@asociados/shared";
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
  /** Reemplaza el plano completo en una sola operación. */
  importar(propiedadId: number, datos: DatosLoteo, guardar: LoteGuardado[], borrar: string[]): Promise<void>;
}

/** Puerto hacia el módulo de propiedades: un loteo cuelga de una propiedad de tipo loteo. */
export interface ConsultaPropiedades {
  esLoteo(propiedadId: number): Promise<boolean>;
}
