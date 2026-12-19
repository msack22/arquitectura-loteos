import { z } from "zod";
import { FechaSchema } from "./lotes.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Revision = z.number().int().positive();

// ---------------------------------------------------------------------------
// Planos: los PDF que ya tiene el estudio, con versiones. No se dibujan acá. Son privados, como los archivos de
// obra: se guardan en el mismo lugar y se leen por la misma ruta con sesión.

/** Nombre que genera el sistema al subir un plano: uuid + .pdf. */
export const NOMBRE_PLANO = /^[0-9a-f-]{36}\.pdf$/;
export const ArchivoPlanoSchema = z.string().regex(NOMBRE_PLANO, "Archivo no válido");
/** Los planos pesan más que un comprobante. */
export const TAMANO_MAXIMO_PLANO_MB = 40;

export const CATEGORIAS_PLANO = [
  "municipal",
  "arquitectura",
  "estructura",
  "sanitaria",
  "electrica",
  "gas",
  "otro",
] as const;
export const CategoriaPlanoSchema = z.enum(CATEGORIAS_PLANO);
export type CategoriaPlano = z.infer<typeof CategoriaPlanoSchema>;
export const ETIQUETA_CATEGORIA_PLANO: Record<CategoriaPlano, string> = {
  municipal: "Municipal",
  arquitectura: "Arquitectura",
  estructura: "Estructura",
  sanitaria: "Instalación sanitaria",
  electrica: "Instalación eléctrica",
  gas: "Instalación de gas",
  otro: "Otro",
};

/** borrador → visado (por el Colegio) → conforme a obra (lo que se construyó, al final). */
export const ESTADOS_VERSION_PLANO = ["borrador", "visado", "conforme_a_obra"] as const;
export const EstadoVersionPlanoSchema = z.enum(ESTADOS_VERSION_PLANO);
export type EstadoVersionPlano = z.infer<typeof EstadoVersionPlanoSchema>;
export const ETIQUETA_ESTADO_PLANO: Record<EstadoVersionPlano, string> = {
  borrador: "Borrador",
  visado: "Visado",
  conforme_a_obra: "Conforme a obra",
};

export const DatosPlanoSchema = z
  .object({ nombre: texto(120).min(1), categoria: CategoriaPlanoSchema })
  .strict();
export type DatosPlano = z.infer<typeof DatosPlanoSchema>;

/** Un plano nuevo llega con su primer PDF. */
export const NuevoPlanoSchema = DatosPlanoSchema.extend({
  archivo: ArchivoPlanoSchema,
  nota: vacioANull(texto(300)),
}).strict();
export type NuevoPlano = z.infer<typeof NuevoPlanoSchema>;

export const EditarPlanoSchema = DatosPlanoSchema.extend({ revision: Revision }).strict();
export type EditarPlano = z.infer<typeof EditarPlanoSchema>;

export const NuevaVersionPlanoSchema = z
  .object({ revision: Revision, archivo: ArchivoPlanoSchema, nota: vacioANull(texto(300)) })
  .strict();
export type NuevaVersionPlano = z.infer<typeof NuevaVersionPlanoSchema>;

export const CambioEstadoPlanoSchema = z
  .object({ revision: Revision, estado: EstadoVersionPlanoSchema, fecha: FechaSchema })
  .strict();
export type CambioEstadoPlano = z.infer<typeof CambioEstadoPlanoSchema>;

export const VersionPlanoSchema = z.object({
  numero: z.number().int().positive(),
  archivo: ArchivoPlanoSchema,
  estado: EstadoVersionPlanoSchema,
  nota: z.string().nullable(),
  subida_por: z.string(),
  subida_el: z.iso.datetime({ offset: true }),
  /** Cuándo se visó o se marcó conforme a obra (la fecha que dice el sello, no la de carga). */
  estado_el: FechaSchema.nullable(),
  estado_por: z.string().nullable(),
});
export type VersionPlano = z.infer<typeof VersionPlanoSchema>;

export const PlanoSchema = z.object({
  id: Id,
  proyecto: z.object({ id: Id, nombre: z.string() }),
  nombre: z.string(),
  categoria: CategoriaPlanoSchema,
  revision: Revision,
  /** De la más nueva a la más vieja. Nunca vacía. */
  versiones: z.array(VersionPlanoSchema).min(1),
});
export type Plano = z.infer<typeof PlanoSchema>;
export const PlanosSchema = z.array(PlanoSchema);
