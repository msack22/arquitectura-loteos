import { z } from "zod";
import { FechaSchema } from "./lotes.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Revision = z.number().int().positive();
const Instante = z.iso.datetime({ offset: true });

// ---------------------------------------------------------------------------
// Seguimiento de obra (Sprint 8): visitas desde el celular, libro de obra y pendientes de cada proyecto.

/** Fotos de una visita: solo imágenes (no PDF), subidas antes como archivo de obra privado. */
export const NOMBRE_FOTO_VISITA = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;
export const FotoVisitaSchema = z
  .object({
    archivo: z.string().regex(NOMBRE_FOTO_VISITA, "Foto no válida"),
    nota: vacioANull(texto(200)),
  })
  .strict();
export type FotoVisita = z.infer<typeof FotoVisitaSchema>;
export const MAXIMO_FOTOS_VISITA = 20;

/** Dónde se cargó la visita, si la persona dejó usar la ubicación del celular. */
export const UbicacionVisitaSchema = z
  .object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    /** Radio de error que informa el celular, en metros. */
    precision_m: z.number().nonnegative().max(100_000),
  })
  .strict();
export type UbicacionVisita = z.infer<typeof UbicacionVisitaSchema>;

export const DatosVisitaSchema = z
  .object({
    fecha: FechaSchema,
    observaciones: texto(4000).min(1, "Escribí qué se vio en la visita"),
    ubicacion: UbicacionVisitaSchema.nullable(),
    fotos: z.array(FotoVisitaSchema).max(MAXIMO_FOTOS_VISITA),
    /** Si se muestra en el portal del cliente. */
    visible_cliente: z.boolean(),
  })
  .strict()
  .refine((v) => new Set(v.fotos.map((f) => f.archivo)).size === v.fotos.length, "Hay fotos repetidas");
export type DatosVisita = z.infer<typeof DatosVisitaSchema>;

export const GuardarVisitaSchema = z.object({ revision: Revision, visita: DatosVisitaSchema }).strict();
export type GuardarVisita = z.infer<typeof GuardarVisitaSchema>;

export const VisitaSchema = z.object({
  id: Id,
  proyecto_id: Id,
  revision: Revision,
  fecha: FechaSchema,
  observaciones: z.string(),
  ubicacion: UbicacionVisitaSchema.nullable(),
  fotos: z.array(FotoVisitaSchema),
  visible_cliente: z.boolean(),
  cargada_por: z.string(),
  cargada_el: Instante,
});
export type Visita = z.infer<typeof VisitaSchema>;
export const VisitasSchema = z.array(VisitaSchema);

// ---------------------------------------------------------------------------
// Libro de obra: órdenes de servicio (de la dirección de obra al constructor) y notas de pedido (del constructor
// a la dirección), numeradas por separado en cada proyecto. Como un libro en papel, un asiento no se edita ni se
// borra: se anula con motivo y conserva su número.

export const TIPOS_ASIENTO = ["orden_servicio", "nota_pedido"] as const;
export const TipoAsientoSchema = z.enum(TIPOS_ASIENTO);
export type TipoAsiento = z.infer<typeof TipoAsientoSchema>;
export const ETIQUETA_TIPO_ASIENTO: Record<TipoAsiento, string> = {
  orden_servicio: "Orden de servicio",
  nota_pedido: "Nota de pedido",
};
export const SIGLA_TIPO_ASIENTO: Record<TipoAsiento, string> = { orden_servicio: "OS", nota_pedido: "NP" };

export const NuevoAsientoSchema = z
  .object({
    tipo: TipoAsientoSchema,
    fecha: FechaSchema,
    asunto: texto(120).min(1, "Poné un asunto"),
    texto: texto(6000).min(1, "Escribí el contenido"),
  })
  .strict();
export type NuevoAsiento = z.infer<typeof NuevoAsientoSchema>;

export const AnularAsientoSchema = z
  .object({ motivo: texto(300).min(3, "Explicá por qué se anula") })
  .strict();

export const AsientoSchema = z.object({
  id: Id,
  proyecto_id: Id,
  tipo: TipoAsientoSchema,
  numero: z.number().int().positive(),
  fecha: FechaSchema,
  asunto: z.string(),
  texto: z.string(),
  emitido_por: z.string(),
  emitido_el: Instante,
  anulacion: z.object({ por: z.string(), el: Instante, motivo: z.string() }).nullable(),
});
export type Asiento = z.infer<typeof AsientoSchema>;
export const AsientosSchema = z.array(AsientoSchema);

/** "OS 3", "NP 12". */
export const nombreAsiento = (a: Pick<Asiento, "tipo" | "numero">) =>
  `${SIGLA_TIPO_ASIENTO[a.tipo]} ${a.numero}`;

// ---------------------------------------------------------------------------
// Pendientes: lo que queda por hacer en la obra, con responsable y fecha opcionales.

export const DatosPendienteSchema = z
  .object({
    texto: texto(300).min(1, "Escribí el pendiente"),
    responsable: vacioANull(texto(80)),
    vence_el: FechaSchema.nullable(),
  })
  .strict();
export type DatosPendiente = z.infer<typeof DatosPendienteSchema>;

export const GuardarPendienteSchema = DatosPendienteSchema.extend({ revision: Revision }).strict();
export const MarcarPendienteSchema = z.object({ revision: Revision, hecho: z.boolean() }).strict();

export const PendienteSchema = z.object({
  id: Id,
  proyecto_id: Id,
  revision: Revision,
  texto: z.string(),
  responsable: z.string().nullable(),
  vence_el: FechaSchema.nullable(),
  /** Ya venció y no está hecho. */
  atrasado: z.boolean(),
  hecho: z.object({ el: FechaSchema, por: z.string() }).nullable(),
  creado_por: z.string(),
  creado_el: Instante,
});
export type Pendiente = z.infer<typeof PendienteSchema>;
export const PendientesSchema = z.array(PendienteSchema);
