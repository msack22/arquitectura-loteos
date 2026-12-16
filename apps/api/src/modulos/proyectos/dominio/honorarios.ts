import type { Dinero, HonorarioEtapa } from "@asociados/shared";

/**
 * Strategy: cada forma de cobrar una etapa calcula su honorario. Una forma nueva (por ejemplo, un monto por m²)
 * es una entrada más en este registro y en `HonorarioEtapaSchema`; el resto del módulo no cambia.
 */
type Estrategias = {
  [T in HonorarioEtapa["tipo"]]: (
    honorario: Extract<HonorarioEtapa, { tipo: T }>,
    base: { honorario_total: Dinero | null },
  ) => Dinero | null;
};

export const redondear = (n: number) => Math.round(n * 100) / 100;

const ESTRATEGIAS: Estrategias = {
  monto: (h) => ({ monto: h.monto, moneda: h.moneda }),
  // Sin honorario total no hay de qué sacar el porcentaje: la etapa queda sin calcular.
  porcentaje: (h, base) =>
    base.honorario_total
      ? {
          monto: redondear((base.honorario_total.monto * h.porcentaje) / 100),
          moneda: base.honorario_total.moneda,
        }
      : null,
};

export function calcularHonorario(
  honorario: HonorarioEtapa | null,
  base: { honorario_total: Dinero | null },
): Dinero | null {
  if (!honorario) return null;
  const estrategia = ESTRATEGIAS[honorario.tipo] as (h: HonorarioEtapa, b: typeof base) => Dinero | null;
  return estrategia(honorario, base);
}
