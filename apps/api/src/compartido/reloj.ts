/** Puerto: la hora actual. Las pruebas usan un reloj fijo. */
export interface Reloj {
  ahora(): Date;
}

export const relojDelSistema: Reloj = { ahora: () => new Date() };

export const relojFijo = (iso: string): Reloj => ({ ahora: () => new Date(iso) });

const formatoFecha = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** AAAA-MM-DD del día en Argentina (las reservas vencen por día, no por hora UTC). */
export const fechaEnArgentina = (instante: Date) => formatoFecha.format(instante);

/** Suma días a una fecha AAAA-MM-DD (la misma función que usa el panel). */
export { sumarDias } from "@asociados/shared";
