import { textoDinero, type Moneda, type TipoAvisoAlquiler } from "@asociados/shared";

export const montoTexto = (monto: number | null, moneda: Moneda) =>
  monto === null ? "Sin calcular" : textoDinero({ monto, moneda });

const MESES = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
/** 2026-05 → "mayo de 2026" */
export const nombreDelMes = (periodo: string) => MESES.format(new Date(`${periodo}-01T00:00:00Z`));

export const ETIQUETA_AVISO: Record<TipoAvisoAlquiler, string> = {
  ajuste: "Ajuste",
  falta_indice: "Falta un índice",
  cobro_atrasado: "Cobro atrasado",
  vencimiento: "Termina",
};

export const ETIQUETA_ESTADO_MES = {
  cobrado: "Cobrado",
  atrasado: "Atrasado",
  a_vencer: "A vencer",
  sin_monto: "Falta el índice",
} as const;
