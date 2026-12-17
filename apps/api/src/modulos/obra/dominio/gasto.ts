import { convertir, type Contacto, type GastoEntrada, type Moneda, type TipoCambio } from "@asociados/shared";
import { conflicto, ErrorDeDominio } from "../../../compartido/errores.ts";
import type { VersionReferencia } from "./referencia.ts";

export interface GastoGuardado {
  id: number;
  presupuesto_id: number;
  fecha: string;
  rubro_ref: string | null;
  /** El nombre del rubro al cargarlo (si una versión nueva lo renombra o lo saca, el gasto se sigue entendiendo). */
  rubro_nombre: string | null;
  proveedor_id: number | null;
  descripcion: string;
  moneda: Moneda;
  monto: number;
  tipo_cambio: TipoCambio | null;
  comprobante: string | null;
  cargado_por: string;
  cargado_el: string;
  anulado: { por: string; el: string; motivo: string } | null;
}

export function nuevoGasto(
  entrada: GastoEntrada,
  ctx: {
    presupuestoId: number;
    version: VersionReferencia;
    proveedor: Contacto | null;
    /** El último tipo de cambio cargado hasta la fecha del gasto. */
    tipoCambio: TipoCambio | null;
    hoy: string;
    por: string;
    ahora: string;
  },
): Omit<GastoGuardado, "id"> {
  if (entrada.fecha > ctx.hoy) throw new ErrorDeDominio("La fecha no puede ser futura.", "dato_invalido");
  const rubro = entrada.rubro_ref ? ctx.version.rubros.find((r) => r.ref === entrada.rubro_ref) : null;
  if (entrada.rubro_ref && !rubro) {
    throw new ErrorDeDominio("Ese rubro no está en la versión aprobada del presupuesto.", "dato_invalido");
  }
  if (entrada.proveedor_id !== null && (!ctx.proveedor || ctx.proveedor.tipo === "cliente")) {
    throw new ErrorDeDominio("Elegí un proveedor o contratista de Contactos.", "dato_invalido");
  }
  const otraMoneda = entrada.moneda !== ctx.version.moneda;
  if (otraMoneda && !ctx.tipoCambio) {
    throw new ErrorDeDominio(
      `El gasto está en otra moneda que el presupuesto: cargá en Índices el tipo de cambio del ${entrada.fecha} o de un día anterior.`,
      "falta_tipo_cambio",
    );
  }
  return {
    presupuesto_id: ctx.presupuestoId,
    fecha: entrada.fecha,
    rubro_ref: rubro?.ref ?? null,
    rubro_nombre: rubro?.nombre ?? null,
    proveedor_id: entrada.proveedor_id,
    descripcion: entrada.descripcion,
    moneda: entrada.moneda,
    monto: entrada.monto,
    tipo_cambio: otraMoneda ? ctx.tipoCambio : null,
    comprobante: entrada.comprobante,
    cargado_por: ctx.por,
    cargado_el: ctx.ahora,
    anulado: null,
  };
}

export function anularGasto(g: GastoGuardado, motivo: string, por: string, ahora: string): GastoGuardado {
  if (g.anulado) throw conflicto("Ese gasto ya está anulado.");
  return { ...g, anulado: { por, el: ahora, motivo } };
}

/** El monto en la moneda de la versión: null si hay que convertirlo y el gasto no guardó tipo de cambio. */
export function montoEn(g: GastoGuardado, moneda: Moneda): number | null {
  if (g.moneda === moneda) return g.monto;
  return g.tipo_cambio ? convertir(g.monto, g.moneda, g.tipo_cambio).monto : null;
}
