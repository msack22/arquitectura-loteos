import { convertir, redondear, type Comparacion, type TipoCambio } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import { calcular, resumenVersion, type VersionGuardada } from "./presupuesto.ts";

const variacion = (a: number | null, b: number | null) =>
  a && b !== null ? redondear(((b - a) / a) * 100) : null;

/**
 * Compara dos versiones rubro por rubro e ítem por ítem (por su referencia estable, aunque cambie el nombre).
 * Todo se muestra en la moneda de `b`; si `a` está en otra, se pasa con el tipo de cambio de `a`.
 */
export function compararVersiones(a: VersionGuardada, b: VersionGuardada): Comparacion {
  let conversion: TipoCambio | null = null;
  let k = 1;
  if (a.moneda !== b.moneda) {
    if (!a.tipo_cambio) {
      throw new ErrorDeDominio(
        `La versión ${a.numero} está en otra moneda y no tiene tipo de cambio: cargalo para comparar.`,
        "falta_tipo_cambio",
      );
    }
    conversion = a.tipo_cambio;
    k = convertir(1_000_000, a.moneda, a.tipo_cambio).monto / 1_000_000;
  }
  const ca = calcular(a);
  const cb = calcular(b);
  const enB = (n: number) => redondear(n * k);

  const rubrosA = new Map(ca.rubros.map((r) => [r.ref, r]));
  const refs = [
    ...cb.rubros.map((r) => r.ref),
    ...ca.rubros.map((r) => r.ref).filter((r) => !cb.rubros.some((x) => x.ref === r)),
  ];

  const rubros = refs.map((ref) => {
    const ra = rubrosA.get(ref) ?? null;
    const rb = cb.rubros.find((r) => r.ref === ref) ?? null;
    const itemsA = new Map((ra?.items ?? []).map((i) => [i.ref, i]));
    const itemsB = rb?.items ?? [];
    const refsItems = [
      ...itemsB.map((i) => i.ref),
      ...(ra?.items ?? []).map((i) => i.ref).filter((r) => !itemsB.some((x) => x.ref === r)),
    ];
    const items = refsItems.map((r) => {
      const ia = itemsA.get(r) ?? null;
      const ib = itemsB.find((i) => i.ref === r) ?? null;
      const lado = (i: typeof ia, conv: (n: number) => number) =>
        i && { cantidad: i.cantidad, precio_unitario: conv(i.precio_unitario), subtotal: conv(i.subtotal) };
      const la = lado(ia, enB);
      const lb = lado(ib, (n) => n);
      return {
        ref: r,
        descripcion: (ib ?? ia)!.descripcion,
        unidad: (ib ?? ia)!.unidad,
        a: la,
        b: lb,
        diferencia: redondear((lb?.subtotal ?? 0) - (la?.subtotal ?? 0)),
      };
    });
    const ta = ra ? enB(ra.total) : null;
    const tb = rb ? rb.total : null;
    return {
      ref,
      nombre: (rb ?? ra)!.nombre,
      a: ta,
      b: tb,
      diferencia: redondear((tb ?? 0) - (ta ?? 0)),
      variacion_pct: variacion(ta, tb),
      items,
    };
  });

  const totalA = enB(ca.totales.total);
  const totalB = cb.totales.total;
  return {
    a: resumenVersion(a),
    b: resumenVersion(b),
    moneda: b.moneda,
    conversion,
    rubros,
    totales: {
      a: totalA,
      b: totalB,
      diferencia: redondear(totalB - totalA),
      variacion_pct: variacion(totalA, totalB),
    },
  };
}
