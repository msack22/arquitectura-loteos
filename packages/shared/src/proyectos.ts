import { z } from "zod";
import type { Rol } from "./auth.ts";
import { FechaSchema } from "./lotes.ts";
import { MonedaSchema, type Moneda } from "./propiedades.ts";

/** Quiénes ven y cargan proyectos, contactos, honorarios y cobros. */
export const ROLES_ARQUITECTURA: readonly Rol[] = ["admin", "arquitectura"];

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
/** Un texto vacío (o solo espacios) se guarda como null. */
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const opcional = (max: number) => vacioANull(texto(max));

// ---------------------------------------------------------------------------
// Contactos: clientes, contratistas y proveedores. Son datos personales: viven solo en la base.

export const TIPOS_CONTACTO = ["cliente", "contratista", "proveedor"] as const;
export const TipoContactoSchema = z.enum(TIPOS_CONTACTO);
export type TipoContacto = z.infer<typeof TipoContactoSchema>;

export const ETIQUETA_TIPO_CONTACTO: Record<TipoContacto, string> = {
  cliente: "Cliente",
  contratista: "Contratista",
  proveedor: "Proveedor",
};

export const ContactoEntradaSchema = z
  .object({
    tipo: TipoContactoSchema,
    nombre: texto(120).min(1),
    telefono: vacioANull(texto(30).regex(/^[+\d][\d\s()-]*$/, "Solo números, espacios, guiones y +")),
    email: vacioANull(z.string().trim().toLowerCase().pipe(z.email().max(200))),
    /** Para facturar: 11 dígitos; se aceptan guiones al escribirlo. */
    cuit: vacioANull(
      z
        .string()
        .transform((v) => v.replace(/[-\s]/g, ""))
        .pipe(z.string().regex(/^\d{11}$/, "El CUIT tiene 11 dígitos")),
    ),
    notas: opcional(1000),
  })
  .strict();
export type ContactoEntrada = z.infer<typeof ContactoEntradaSchema>;

export const ContactoSchema = z.object({
  id: Id,
  tipo: TipoContactoSchema,
  nombre: z.string(),
  telefono: z.string().nullable(),
  email: z.string().nullable(),
  cuit: z.string().nullable(),
  notas: z.string().nullable(),
});
export type Contacto = z.infer<typeof ContactoSchema>;
export const ListaContactosSchema = z.array(ContactoSchema);

// ---------------------------------------------------------------------------
// Proyectos

export const TIPOS_OBRA = [
  "vivienda",
  "ampliacion",
  "refaccion",
  "comercial",
  "regularizacion",
  "otro",
] as const;
export const TipoObraSchema = z.enum(TIPOS_OBRA);
export type TipoObra = z.infer<typeof TipoObraSchema>;
export const ETIQUETA_TIPO_OBRA: Record<TipoObra, string> = {
  vivienda: "Vivienda nueva",
  ampliacion: "Ampliación",
  refaccion: "Refacción",
  comercial: "Local o comercio",
  regularizacion: "Regularización",
  otro: "Otro",
};

export const ESTADOS_PROYECTO = ["activo", "pausado", "terminado", "cancelado"] as const;
export const EstadoProyectoSchema = z.enum(ESTADOS_PROYECTO);
export type EstadoProyecto = z.infer<typeof EstadoProyectoSchema>;
export const ETIQUETA_ESTADO_PROYECTO: Record<EstadoProyecto, string> = {
  activo: "Activo",
  pausado: "Pausado",
  terminado: "Terminado",
  cancelado: "Cancelado",
};

/** Un proyecto está en un lote de un loteo del estudio o en una dirección cualquiera. */
export const UbicacionProyectoSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("lote"), propiedad_id: Id, lote_id: z.string().min(1).max(40) }).strict(),
  z
    .object({ tipo: z.literal("direccion"), direccion: texto(160).min(1), localidad: texto(80).min(1) })
    .strict(),
]);
export type UbicacionProyecto = z.infer<typeof UbicacionProyectoSchema>;

export const DineroSchema = z.object({
  monto: z.number().nonnegative().max(1_000_000_000_000),
  moneda: MonedaSchema,
});
export type Dinero = z.infer<typeof DineroSchema>;

export const ProyectoEntradaSchema = z
  .object({
    nombre: texto(120).min(1),
    cliente_id: Id,
    ubicacion: UbicacionProyectoSchema,
    tipo_obra: TipoObraSchema,
    superficie_m2: z.number().positive().max(1_000_000).nullable(),
    estado: EstadoProyectoSchema,
    /** Base para las etapas que cobran un porcentaje. */
    honorario_total: DineroSchema.nullable(),
    notas: opcional(2000),
  })
  .strict();
export type ProyectoEntrada = z.infer<typeof ProyectoEntradaSchema>;

/** Al editar se manda la versión leída: si otra persona guardó antes, el servidor responde 409. */
export const EdicionProyectoSchema = ProyectoEntradaSchema.extend({ version: z.number().int().positive() });
export type EdicionProyecto = z.infer<typeof EdicionProyectoSchema>;

// ---------------------------------------------------------------------------
// Etapas del encargo (Manual del Ejercicio Profesional) y honorarios por etapa

export const ETAPAS = [
  "croquis",
  "anteproyecto",
  "documentacion",
  "presupuesto",
  "direccion_obra",
  "final_obra",
] as const;
export const EtapaClaveSchema = z.enum(ETAPAS);
export type EtapaClave = z.infer<typeof EtapaClaveSchema>;
export const ETIQUETA_ETAPA: Record<EtapaClave, string> = {
  croquis: "Croquis preliminar",
  anteproyecto: "Anteproyecto",
  documentacion: "Documentación de proyecto",
  presupuesto: "Presupuesto o licitación",
  direccion_obra: "Dirección de obra",
  final_obra: "Final de obra",
};

export const ESTADOS_ETAPA = ["pendiente", "en_curso", "terminada"] as const;
export const EstadoEtapaSchema = z.enum(ESTADOS_ETAPA);
export type EstadoEtapa = z.infer<typeof EstadoEtapaSchema>;
export const ETIQUETA_ESTADO_ETAPA: Record<EstadoEtapa, string> = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  terminada: "Terminada",
};

/** Cómo se calcula el honorario de una etapa (cada forma es una estrategia en la API). */
export const HonorarioEtapaSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("monto"), monto: DineroSchema.shape.monto, moneda: MonedaSchema }).strict(),
  z.object({ tipo: z.literal("porcentaje"), porcentaje: z.number().positive().max(100) }).strict(),
]);
export type HonorarioEtapa = z.infer<typeof HonorarioEtapaSchema>;

export const EtapaSchema = z.object({
  clave: EtapaClaveSchema,
  estado: EstadoEtapaSchema,
  inicio_el: FechaSchema.nullable(),
  fin_previsto_el: FechaSchema.nullable(),
  fin_el: FechaSchema.nullable(),
  honorario: HonorarioEtapaSchema.nullable(),
});
export type Etapa = z.infer<typeof EtapaSchema>;

export const CambioEtapaSchema = z
  .object({
    version: z.number().int().positive(),
    estado: EstadoEtapaSchema.optional(),
    inicio_el: FechaSchema.nullable().optional(),
    fin_previsto_el: FechaSchema.nullable().optional(),
    fin_el: FechaSchema.nullable().optional(),
    honorario: HonorarioEtapaSchema.nullable().optional(),
  })
  .strict();
export type CambioEtapa = z.infer<typeof CambioEtapaSchema>;

// ---------------------------------------------------------------------------
// Cobros de honorarios e hitos

export const MEDIOS_COBRO = ["transferencia", "efectivo", "cheque", "otro"] as const;
export const MedioCobroSchema = z.enum(MEDIOS_COBRO);
export type MedioCobro = z.infer<typeof MedioCobroSchema>;
export const ETIQUETA_MEDIO_COBRO: Record<MedioCobro, string> = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
  cheque: "Cheque",
  otro: "Otro",
};

export const CobroEntradaSchema = z
  .object({
    version: z.number().int().positive(),
    etapa: EtapaClaveSchema,
    fecha: FechaSchema,
    monto: z.number().positive().max(1_000_000_000_000),
    moneda: MonedaSchema,
    medio: MedioCobroSchema,
    nota: opcional(300),
  })
  .strict();
export type CobroEntrada = z.infer<typeof CobroEntradaSchema>;

export const CobroSchema = z.object({
  id: Id,
  etapa: EtapaClaveSchema,
  fecha: FechaSchema,
  monto: z.number(),
  moneda: MonedaSchema,
  medio: MedioCobroSchema,
  nota: z.string().nullable(),
  registrado_por: z.string(),
});
export type Cobro = z.infer<typeof CobroSchema>;

export const HitoEntradaSchema = z
  .object({ fecha: FechaSchema, titulo: texto(120).min(1), detalle: opcional(1000) })
  .strict();
export type HitoEntrada = z.infer<typeof HitoEntradaSchema>;

export const HitoSchema = z.object({
  id: Id,
  fecha: FechaSchema,
  titulo: z.string(),
  detalle: z.string().nullable(),
  registrado_por: z.string(),
});
export type Hito = z.infer<typeof HitoSchema>;

// ---------------------------------------------------------------------------
// Lo que devuelve la API

/** Montos por moneda (los pesos y los dólares no se suman entre sí). */
export const TotalesSchema = z.partialRecord(MonedaSchema, z.number());
export type Totales = Partial<Record<Moneda, number>>;

export const EtapaDetalleSchema = EtapaSchema.extend({
  /** Honorario ya calculado; null si no está definido o falta el honorario total del proyecto. */
  honorario_calculado: DineroSchema.nullable(),
  cobrado: z.number(),
  saldo: z.number().nullable(),
  atrasada: z.boolean(),
});
export type EtapaDetalle = z.infer<typeof EtapaDetalleSchema>;

export const ProyectoResumenSchema = z.object({
  id: Id,
  version: z.number().int().positive(),
  nombre: z.string(),
  cliente: z.object({ id: Id, nombre: z.string() }),
  ubicacion: UbicacionProyectoSchema,
  tipo_obra: TipoObraSchema,
  estado: EstadoProyectoSchema,
  etapa_actual: EtapaClaveSchema.nullable(),
  creado_el: z.iso.datetime({ offset: true }),
});
export type ProyectoResumen = z.infer<typeof ProyectoResumenSchema>;
export const ListaProyectosSchema = z.array(ProyectoResumenSchema);

export const ProyectoDetalleSchema = ProyectoResumenSchema.extend({
  superficie_m2: z.number().nullable(),
  honorario_total: DineroSchema.nullable(),
  notas: z.string().nullable(),
  etapas: z.array(EtapaDetalleSchema),
  cobros: z.array(CobroSchema),
  hitos: z.array(HitoSchema),
  totales: z.object({ honorarios: TotalesSchema, cobrado: TotalesSchema, saldo: TotalesSchema }),
});
export type ProyectoDetalle = z.infer<typeof ProyectoDetalleSchema>;

export const TIPOS_EVENTO = [
  "proyecto_creado",
  "etapa_iniciada",
  "etapa_terminada",
  "etapa_prevista",
  "cobro",
  "hito",
  "presupuesto",
  "certificado",
  "tramite",
  "plano",
  "visita",
  "libro_obra",
  "pendiente",
] as const;
export const TipoEventoSchema = z.enum(TIPOS_EVENTO);
export type TipoEvento = z.infer<typeof TipoEventoSchema>;

/** Una entrada de la línea de tiempo. `futuro`: todavía no pasó (por ejemplo, el fin previsto de una etapa). */
export const EventoLineaDeTiempoSchema = z.object({
  fecha: FechaSchema,
  tipo: TipoEventoSchema,
  titulo: z.string(),
  detalle: z.string().nullable(),
  futuro: z.boolean(),
  atrasado: z.boolean(),
  /** Solo en los hitos cargados a mano: permite borrarlos desde la línea de tiempo. */
  hito_id: Id.nullable(),
});
export type EventoLineaDeTiempo = z.infer<typeof EventoLineaDeTiempoSchema>;
export const LineaDeTiempoSchema = z.array(EventoLineaDeTiempoSchema);

const enteros = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const conCentavos = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1.500" o "250.000,50": sin decimales si es entero; si no, siempre con dos (nunca "250.000,5"). */
export const textoImporte = (n: number) =>
  Math.abs(n - Math.round(n)) < 0.005 ? enteros.format(Math.round(n)) : conCentavos.format(n);

/** "US$ 1.500" o "$ 250.000,50". */
export const textoDinero = (d: Dinero) => `${d.moneda === "USD" ? "US$" : "$"} ${textoImporte(d.monto)}`;
