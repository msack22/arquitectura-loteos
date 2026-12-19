import {
  MONEDAS,
  textoDinero,
  type Propiedad,
  type Totales,
  type UbicacionProyecto,
} from "@asociados/shared";

/** 2026-12-16 → 16/12/2026 */
export const fechaCorta = (f: string | null) => (f ? f.split("-").reverse().join("/") : "—");

const diaEnArgentina = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

/** Hoy en Argentina, AAAA-MM-DD (para los valores por defecto de las fechas). */
export const hoyEnArgentina = () => diaEnArgentina.format(new Date());

/** El día en Argentina de un instante ISO (de noche, en UTC ya es el día siguiente). */
export const diaDeInstante = (iso: string) => diaEnArgentina.format(new Date(iso));

export function ubicacionTexto(u: UbicacionProyecto, propiedades: readonly Propiedad[]) {
  if (u.tipo === "direccion") return `${u.direccion}, ${u.localidad}`;
  const loteo = propiedades.find((p) => p.id === u.propiedad_id);
  return `${loteo?.titulo ?? `Loteo #${u.propiedad_id}`}, lote ${u.lote_id}`;
}

/** "US$ 1.200 · $ 300.000", o "—" si no hay montos. */
export const totalesTexto = (t: Totales) =>
  MONEDAS.filter((m) => t[m] !== undefined)
    .map((m) => textoDinero({ monto: t[m]!, moneda: m }))
    .join(" · ") || "—";
