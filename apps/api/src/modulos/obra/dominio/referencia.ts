import { redondear, type EstadoVersion, type Moneda } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";

/**
 * Lo que la obra necesita de un presupuesto (llega por el puerto ConsultaPresupuestos, ya calculado): las
 * versiones con el total de cada rubro. La obra se mide contra la última versión aprobada.
 */
export interface RubroReferencia {
  ref: string;
  nombre: string;
  /** Costo directo del rubro. */
  total: number;
}

export interface VersionReferencia {
  numero: number;
  estado: EstadoVersion;
  moneda: Moneda;
  fecha: string;
  iva_pct: number;
  rubros: RubroReferencia[];
  costo_directo: number;
  /** Precio final, con gastos generales e IVA. */
  total: number;
}

export interface PresupuestoReferencia {
  id: number;
  titulo: string;
  proyecto: { id: number; nombre: string; cliente: string; ubicacion: string };
  /** Por número, de la 1 en adelante. */
  versiones: VersionReferencia[];
}

export const versionAprobada = (p: PresupuestoReferencia): VersionReferencia | null =>
  p.versiones.filter((v) => v.estado === "aprobado").at(-1) ?? null;

export function exigirAprobada(p: PresupuestoReferencia): VersionReferencia {
  const v = versionAprobada(p);
  if (!v) {
    throw new ErrorDeDominio(
      "Primero el cliente tiene que aprobar una versión del presupuesto: los gastos y certificados se miden contra ella.",
      "sin_version_aprobada",
    );
  }
  return v;
}

export function versionNumero(p: PresupuestoReferencia, numero: number): VersionReferencia {
  const v = p.versiones.find((x) => x.numero === numero);
  // Un certificado apunta a una versión aprobada, que no se borra ni cambia: si falta, el dato está roto.
  if (!v) throw new Error(`falta la versión ${numero} del presupuesto ${p.id}`);
  return v;
}

/** Lo que vale el rubro en el precio final: su parte del costo directo aplicada al total. */
export const precioRubro = (v: VersionReferencia, r: RubroReferencia) =>
  v.costo_directo > 0 ? redondear((v.total * r.total) / v.costo_directo) : 0;

/**
 * Contra qué se comparan los gastos del rubro: su costo directo más IVA. Los comprobantes traen IVA, y los gastos
 * generales y el beneficio no se gastan por rubro.
 */
export const presupuestadoRubro = (v: VersionReferencia, r: RubroReferencia) =>
  redondear(r.total * (1 + v.iva_pct / 100));
