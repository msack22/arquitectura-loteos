import { z } from "zod";

export const ESTADOS_LOTE = ["disponible", "reservado", "vendido"] as const;
export const EstadoLoteSchema = z.enum(ESTADOS_LOTE);
export type EstadoLote = z.infer<typeof EstadoLoteSchema>;

export const ETIQUETA_ESTADO_LOTE: Record<EstadoLote, string> = {
  disponible: "Disponible",
  reservado: "Reservado",
  vendido: "Vendido",
};

/** Propiedades de cada lote en el GeoJSON (EPSG:4326). */
export const LoteSchema = z.object({
  id: z.string().min(1).max(40),
  manzana: z.string().min(1).max(10),
  lote: z.number().int().positive(),
  superficie_m2: z.number().positive(),
  precio_usd: z.number().nonnegative(),
  estado: EstadoLoteSchema,
});
export type Lote = z.infer<typeof LoteSchema>;
