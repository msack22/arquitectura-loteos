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

/** Anillo de un polígono en [longitud, latitud], cerrado (el último punto repite el primero). */
const PosicionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
const AnilloSchema = z
  .array(PosicionSchema)
  .min(4)
  .refine((a) => a[0]?.[0] === a.at(-1)?.[0] && a[0]?.[1] === a.at(-1)?.[1], "El anillo debe estar cerrado");

export const LoteGeoJSONSchema = z.object({
  type: z.literal("Feature"),
  geometry: z.object({ type: z.literal("Polygon"), coordinates: z.array(AnilloSchema).min(1) }),
  properties: LoteSchema,
});

/** Datos generales del loteo, como miembro extra del FeatureCollection. */
export const DatosLoteoSchema = z.object({
  nombre: z.string().min(1).max(80),
  localidad: z.string().min(1).max(80),
  /** Altura aproximada del terreno sobre el elipsoide (m), para ubicar la cámara del mapa 3D. */
  altura_referencia_m: z.number().min(-100).max(5000).default(30),
});

export const LoteoGeoJSONSchema = z
  .object({
    type: z.literal("FeatureCollection"),
    loteo: DatosLoteoSchema,
    features: z.array(LoteGeoJSONSchema).min(1).max(2000),
  })
  .refine((c) => new Set(c.features.map((f) => f.properties.id)).size === c.features.length, {
    message: "Hay lotes con el mismo id",
  });

export type LoteGeoJSON = z.infer<typeof LoteGeoJSONSchema>;
export type LoteoGeoJSON = z.infer<typeof LoteoGeoJSONSchema>;
export type DatosLoteo = z.infer<typeof DatosLoteoSchema>;

export function contarPorEstado(lotes: readonly Pick<Lote, "estado">[]): Record<EstadoLote, number> {
  const conteo: Record<EstadoLote, number> = { disponible: 0, reservado: 0, vendido: 0 };
  for (const l of lotes) conteo[l.estado] += 1;
  return conteo;
}

// ---------------------------------------------------------------------------
// Panel: lotes con su reserva, cambios e historial

/** Fecha sin hora (AAAA-MM-DD), en la zona horaria de Argentina. */
export const FechaSchema = z.iso.date();

export const LotePanelSchema = LoteSchema.extend({
  /** Solo para lotes reservados: el día en que vence la reserva (inclusive). */
  reserva_vence_el: FechaSchema.nullable(),
});
export type LotePanel = z.infer<typeof LotePanelSchema>;

export const LoteoPanelSchema = z.object({
  propiedad_id: z.number().int().positive(),
  loteo: DatosLoteoSchema,
  lotes: z.array(LotePanelSchema),
});
export type LoteoPanel = z.infer<typeof LoteoPanelSchema>;

export const CambioLoteSchema = z
  .object({
    estado: EstadoLoteSchema.optional(),
    precio_usd: z.number().nonnegative().max(1_000_000_000).optional(),
    reserva_vence_el: FechaSchema.optional(),
  })
  .strict()
  .refine((c) => Object.values(c).some((v) => v !== undefined), "No hay nada para cambiar");
export type CambioLote = z.infer<typeof CambioLoteSchema>;

export const CAMPOS_HISTORIAL = ["estado", "precio_usd", "reserva_vence_el"] as const;

export const RegistroHistorialSchema = z.object({
  fecha: z.iso.datetime({ offset: true }),
  usuario: z.string().max(80),
  campo: z.enum(CAMPOS_HISTORIAL),
  antes: z.string().max(40).nullable(),
  despues: z.string().max(40).nullable(),
});
export type RegistroHistorial = z.infer<typeof RegistroHistorialSchema>;

export const ResultadoImportacionSchema = z.object({
  nuevos: z.number().int().min(0),
  actualizados: z.number().int().min(0),
  borrados: z.number().int().min(0),
});
export type ResultadoImportacion = z.infer<typeof ResultadoImportacionSchema>;

export const rutaApiLoteo = (propiedadId: number) => `/api/loteos/${propiedadId}`;
