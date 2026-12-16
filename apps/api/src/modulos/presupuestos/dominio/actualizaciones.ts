import type { Actualizacion, SerieIndice } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";

/** Lo que una estrategia necesita saber de los índices cargados. */
export interface ValoresIndice {
  valor(serie: SerieIndice, periodo: string): number | null;
}

/**
 * Strategy: cada forma de actualizar precios devuelve el factor por el que se multiplican. Una forma nueva
 * (por ejemplo, un índice mixto de materiales y mano de obra) es una entrada más acá y en `ActualizacionSchema`.
 */
type Estrategias = {
  [T in Actualizacion["tipo"]]: (a: Extract<Actualizacion, { tipo: T }>, indices: ValoresIndice) => number;
};

const ESTRATEGIAS: Estrategias = {
  indice: (a, indices) => {
    if (a.hasta < a.desde) {
      throw new ErrorDeDominio("El mes de destino tiene que ser posterior al de origen.", "dato_invalido");
    }
    const desde = indices.valor(a.serie, a.desde);
    const hasta = indices.valor(a.serie, a.hasta);
    const falta = desde === null ? a.desde : hasta === null ? a.hasta : null;
    if (falta) {
      throw new ErrorDeDominio(`Falta cargar el ${a.serie} de ${falta} en Índices.`, "falta_indice");
    }
    return hasta! / desde!;
  },
  porcentaje: (a) => 1 + a.porcentaje / 100,
};

export function factorDeActualizacion(a: Actualizacion | null, indices: ValoresIndice): number {
  if (!a) return 1;
  return (ESTRATEGIAS[a.tipo] as (x: Actualizacion, i: ValoresIndice) => number)(a, indices);
}
