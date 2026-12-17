import { z } from "zod";
import { FechaSchema } from "./lotes.ts";
import { RefSchema, TipoCambioSchema } from "./presupuestos.ts";
import { MonedaSchema } from "./propiedades.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Porcentaje = z.number().min(0).max(100);

// ---------------------------------------------------------------------------
// Archivos de obra: comprobantes de gastos y fotos de respaldo de los certificados. Son privados: solo los ve el
// equipo de arquitectura (nunca pasan por la ruta pública de fotos de propiedades).

/** Nombres que genera el sistema: uuid + extensión. */
export const NOMBRE_ARCHIVO_OBRA = /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;
export const ArchivoObraSchema = z.string().regex(NOMBRE_ARCHIVO_OBRA, "Archivo no válido");
export const urlArchivoObra = (nombre: string) => `/api/panel/archivos/obra/${nombre}`;

// ---------------------------------------------------------------------------
// Gastos de obra: cada uno va a un rubro de la versión aprobada del presupuesto (o a ninguno).

export const GastoEntradaSchema = z
  .object({
    fecha: FechaSchema,
    rubro_ref: RefSchema.nullable(),
    /** Un contacto de tipo proveedor o contratista. */
    proveedor_id: Id.nullable(),
    descripcion: texto(200).min(1),
    moneda: MonedaSchema,
    /** Lo que dice el comprobante, con IVA. */
    monto: z.number().positive().max(1_000_000_000_000),
    comprobante: ArchivoObraSchema.nullable(),
  })
  .strict();
export type GastoEntrada = z.infer<typeof GastoEntradaSchema>;

/** Un gasto cargado mal no se borra: se anula y queda quién, cuándo y por qué. */
export const AnularGastoSchema = z.object({ motivo: texto(300).min(1) }).strict();

export const GastoSchema = z.object({
  id: Id,
  fecha: FechaSchema,
  rubro_ref: RefSchema.nullable(),
  /** El nombre del rubro cuando se cargó el gasto. */
  rubro: z.string().nullable(),
  proveedor: z.object({ id: Id, nombre: z.string() }).nullable(),
  descripcion: z.string(),
  moneda: MonedaSchema,
  monto: z.number(),
  /** Si el gasto está en otra moneda que el presupuesto: el tipo de cambio de su fecha. */
  tipo_cambio: TipoCambioSchema.nullable(),
  /**
   * El monto en la moneda de la versión aprobada (lo que suma en el tablero). null si hay que convertirlo y no
   * hay tipo de cambio cargado para su fecha.
   */
  monto_presupuesto: z.number().nullable(),
  comprobante: ArchivoObraSchema.nullable(),
  cargado_por: z.string(),
  cargado_el: z.iso.datetime({ offset: true }),
  anulado: z.object({ por: z.string(), el: z.iso.datetime({ offset: true }), motivo: z.string() }).nullable(),
});
export type Gasto = z.infer<typeof GastoSchema>;

// ---------------------------------------------------------------------------
// Certificados de avance: el porcentaje acumulado de cada rubro. Lo que se cobra es lo que avanzó desde el
// certificado anterior.

/** borrador → emitido (queda fijo) → cobrado. Se puede deshacer un paso si fue un error. */
export const ESTADOS_CERTIFICADO = ["borrador", "emitido", "cobrado"] as const;
export const EstadoCertificadoSchema = z.enum(ESTADOS_CERTIFICADO);
export type EstadoCertificado = z.infer<typeof EstadoCertificadoSchema>;
export const ETIQUETA_ESTADO_CERTIFICADO: Record<EstadoCertificado, string> = {
  borrador: "Borrador",
  emitido: "Emitido al cliente",
  cobrado: "Cobrado",
};

export const AvanceEntradaSchema = z.object({ rubro_ref: RefSchema, acumulado_pct: Porcentaje }).strict();

export const GuardarCertificadoSchema = z
  .object({
    revision: z.number().int().positive(),
    fecha: FechaSchema,
    /** Los rubros que no vengan quedan con el avance del certificado anterior. */
    avances: z.array(AvanceEntradaSchema).max(60),
    fotos: z.array(ArchivoObraSchema).max(12),
    nota: vacioANull(texto(1000)),
  })
  .strict();
export type GuardarCertificado = z.infer<typeof GuardarCertificadoSchema>;

export const CambioEstadoCertificadoSchema = z
  .object({ revision: z.number().int().positive(), estado: EstadoCertificadoSchema, fecha: FechaSchema })
  .strict();
export type CambioEstadoCertificado = z.infer<typeof CambioEstadoCertificadoSchema>;

export const CertificadoRubroSchema = z.object({
  ref: RefSchema,
  nombre: z.string(),
  /** Lo que vale el rubro en el precio final (con gastos generales e IVA). */
  precio: z.number(),
  anterior_pct: z.number(),
  acumulado_pct: z.number(),
  /** Lo que avanzó en este certificado. */
  avance_pct: z.number(),
  monto: z.number(),
});
export type CertificadoRubro = z.infer<typeof CertificadoRubroSchema>;

export const CertificadoResumenSchema = z.object({
  id: Id,
  numero: z.number().int().positive(),
  estado: EstadoCertificadoSchema,
  fecha: FechaSchema,
  moneda: MonedaSchema,
  /** Lo que se cobra con este certificado. */
  monto: z.number(),
  emitido_el: FechaSchema.nullable(),
  cobrado_el: FechaSchema.nullable(),
});
export type CertificadoResumen = z.infer<typeof CertificadoResumenSchema>;

export const CertificadoSchema = CertificadoResumenSchema.extend({
  presupuesto: z.object({ id: Id, titulo: z.string(), proyecto: z.object({ id: Id, nombre: z.string() }) }),
  /** La versión aprobada del presupuesto con la que se certifica. */
  version_numero: z.number().int().positive(),
  revision: z.number().int().positive(),
  rubros: z.array(CertificadoRubroSchema),
  /** Lo certificado hasta este certificado inclusive. */
  acumulado: z.number(),
  /** El precio total de la obra (la versión aprobada). */
  total_obra: z.number(),
  nota: z.string().nullable(),
  fotos: z.array(ArchivoObraSchema),
  creado_por: z.string(),
  estado_por: z.string().nullable(),
});
export type Certificado = z.infer<typeof CertificadoSchema>;

// ---------------------------------------------------------------------------
// Tablero: presupuestado contra real por rubro, y lo certificado y cobrado.

export const TableroRubroSchema = z.object({
  ref: RefSchema,
  nombre: z.string(),
  /** Costo directo del rubro más IVA (los comprobantes ya traen IVA; los gastos generales no se gastan por rubro). */
  presupuestado: z.number(),
  gastado: z.number(),
  /** gastado − presupuestado: positivo = se gastó de más. */
  desvio: z.number(),
  /** Qué parte de lo presupuestado ya se gastó (null si el rubro no tiene presupuesto). */
  consumido_pct: z.number().nullable(),
  /** Avance del último certificado emitido o cobrado. */
  avance_pct: z.number(),
});
export type TableroRubro = z.infer<typeof TableroRubroSchema>;

export const TableroObraSchema = z.object({
  presupuesto: z.object({ id: Id, titulo: z.string(), proyecto: z.object({ id: Id, nombre: z.string() }) }),
  /** La última versión aprobada (null si todavía no se aprobó ninguna). */
  version: z
    .object({
      numero: z.number().int().positive(),
      moneda: MonedaSchema,
      fecha: FechaSchema,
      total: z.number(),
    })
    .nullable(),
  rubros: z.array(TableroRubroSchema),
  /** Lo gastado sin rubro (por ejemplo, gastos generales de la obra). */
  sin_rubro: z.number(),
  /** Gastos en otra moneda sin tipo de cambio para su fecha: no suman hasta que se cargue en Índices. */
  sin_convertir: z.number().int().nonnegative(),
  totales: z.object({
    presupuestado: z.number(),
    gastado: z.number(),
    desvio: z.number(),
    consumido_pct: z.number().nullable(),
    total_obra: z.number(),
    certificado: z.number(),
    cobrado: z.number(),
    /** Certificados emitidos que todavía no se cobraron. */
    a_cobrar: z.number(),
    falta_certificar: z.number(),
  }),
  /** Del más nuevo al más viejo, con los anulados. */
  gastos: z.array(GastoSchema),
  /** Del más nuevo al más viejo. */
  certificados: z.array(CertificadoResumenSchema),
});
export type TableroObra = z.infer<typeof TableroObraSchema>;
