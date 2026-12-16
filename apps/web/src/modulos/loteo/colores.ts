import type { EstadoLote } from "@asociados/shared";

/** Mismos valores que --lote-* en estilos/tokens.css; Cesium necesita el color en código. */
export const COLOR_ESTADO: Record<EstadoLote, string> = {
  disponible: "#2fbf71",
  reservado: "#f2c230",
  vendido: "#e5484d",
};
