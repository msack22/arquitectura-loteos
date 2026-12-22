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

/**
 * Dirección de una foto 360°: una ruta del propio sitio (`/panoramas/…`) o una dirección https.
 * Nada de `//otro-sitio`, `javascript:` ni `data:`.
 */
const UrlPanoramaSchema = z
  .string()
  .max(500)
  .refine(
    (u) => (/^\/[^/\\]/.test(u) || /^https:\/\/[^\s]+$/.test(u)) && !/\s/.test(u),
    "La foto 360 tiene que ser una ruta del sitio (/panoramas/…) o una dirección https",
  );

/** Foto 360° (equirectangular, 2:1) tomada en un punto del loteo. Se ve como un pin en el mapa 3D. */
export const PanoramaSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, "Id de la foto 360: letras, números, - o _"),
  titulo: z.string().min(1).max(80),
  url: UrlPanoramaSchema,
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type Panorama = z.infer<typeof PanoramaSchema>;

/**
 * Calle de alrededor (o interna) para ubicarse en el plano 2D: una línea por el eje de la calle, en [lon, lat].
 * Puede venir del plano del agrimensor o de OpenStreetMap (en ese caso, con su crédito en `credito_calles`).
 */
export const CalleSchema = z.object({
  nombre: z.string().min(1).max(60).optional(),
  /** `principal`: avenida o ruta, se dibuja más ancha. */
  tipo: z.enum(["principal", "comun"]).default("comun"),
  puntos: z
    .array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]))
    .min(2)
    .max(200),
});
export type Calle = z.infer<typeof CalleSchema>;

/**
 * Cómo se presenta el mapa en la ficha del loteo (se elige en el panel):
 * - `mapa`: el mapa 3D con su llegada tipo dron.
 * - `video_y_mapa`: un video de entrada (dron o Google Earth Studio) y, al terminar, el mapa 3D interactivo.
 * - `video`: solo el video, con un botón para abrir el mapa 3D (el 3D se carga recién si lo piden).
 */
export const MODOS_PRESENTACION = ["mapa", "video_y_mapa", "video"] as const;
export type ModoPresentacion = (typeof MODOS_PRESENTACION)[number];
export const ETIQUETA_MODO_PRESENTACION: Record<ModoPresentacion, string> = {
  mapa: "Solo el mapa 3D",
  video_y_mapa: "Video de entrada y después el mapa 3D",
  video: "Solo el video, con un botón para abrir el mapa 3D",
};

/** Solo videos subidos desde el panel (mismo sitio): así no hace falta abrir la política de seguridad a otros dominios. */
export const UrlVideoSchema = z
  .string()
  .regex(
    /^\/api\/archivos\/videos\/[0-9a-f-]{36}\.(mp4|webm)$/,
    "El video tiene que estar subido desde el panel",
  );

export const PresentacionLoteoSchema = z
  .object({
    modo: z.enum(MODOS_PRESENTACION),
    video: UrlVideoSchema.nullable(),
  })
  .strict()
  .refine((p) => p.modo === "mapa" || p.video !== null, {
    message: "Para mostrar un video, primero subilo.",
    path: ["video"],
  });
export type PresentacionLoteo = z.infer<typeof PresentacionLoteoSchema>;
export const PRESENTACION_POR_DEFECTO: PresentacionLoteo = { modo: "mapa", video: null };

/** Datos generales del loteo, como miembro extra del FeatureCollection. */
export const DatosLoteoSchema = z.object({
  nombre: z.string().min(1).max(80),
  localidad: z.string().min(1).max(80),
  /** Altura aproximada del terreno sobre el elipsoide (m), para ubicar la cámara del mapa 3D. */
  altura_referencia_m: z.number().min(-100).max(5000).default(30),
  /** Fotos 360° del loteo (opcional). */
  panoramas: z
    .array(PanoramaSchema)
    .max(50)
    .default([])
    .refine((p) => new Set(p.map((x) => x.id)).size === p.length, "Hay fotos 360 con el mismo id"),
  /** Calles para ubicarse en el plano 2D (opcional). Al importar, reemplazan a las anteriores. */
  calles: z.array(CalleSchema).max(150).default([]),
  /** Crédito de los datos de las calles, por ejemplo "Calles © colaboradores de OpenStreetMap". */
  credito_calles: z.string().max(100).default(""),
  /** Se elige en el panel; al importar un plano se conserva la que había. */
  presentacion: PresentacionLoteoSchema.default(PRESENTACION_POR_DEFECTO),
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
