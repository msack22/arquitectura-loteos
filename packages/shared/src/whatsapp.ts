import type { Lote } from "./lotes.ts";

/** Número internacional sin "+": entre 8 y 15 dígitos (E.164). */
export function normalizarNumeroWhatsApp(numero: string): string | null {
  const digitos = numero.replace(/[\s()+.-]/g, "");
  return /^\d{8,15}$/.test(digitos) ? digitos : null;
}

/** Link `wa.me` con el mensaje ya escrito. Devuelve null si el número no es válido. */
export function linkWhatsApp(numero: string, mensaje: string): string | null {
  const digitos = normalizarNumeroWhatsApp(numero);
  if (!digitos) return null;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(mensaje)}`;
}

export function mensajeConsultaLote(lote: Pick<Lote, "id" | "manzana" | "lote">, loteo: string): string {
  return `Hola, quiero consultar por el lote ${lote.id} (manzana ${lote.manzana}, lote ${lote.lote}) del ${loteo}.`;
}

export function mensajeConsultaPropiedad(p: { id: number; titulo: string }): string {
  return `Hola, quiero consultar por "${p.titulo}" (ref. ${p.id}).`;
}
