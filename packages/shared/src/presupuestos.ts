import { z } from "zod";
import { FechaSchema } from "./lotes.ts";
import { MonedaSchema, type Moneda } from "./propiedades.ts";
import { ROLES_COMERCIALES, type Rol } from "./auth.ts";
import { DineroSchema, ROLES_ARQUITECTURA } from "./proyectos.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Importe = z.number().nonnegative().max(1_000_000_000_000);
const Porcentaje = z.number().min(0).max(100);

// ---------------------------------------------------------------------------
// Índices por mes y tipo de cambio por día. Los carga el estudio desde el panel: ICC del INDEC e índice CAC para
// los presupuestos; IPC del INDEC e ICL del BCRA para los alquileres (Sprint 9).

export const SERIES_INDICE = ["ICC", "CAC", "IPC", "ICL"] as const;
export const SerieIndiceSchema = z.enum(SERIES_INDICE);
export type SerieIndice = z.infer<typeof SerieIndiceSchema>;
export const ETIQUETA_SERIE: Record<SerieIndice, string> = {
  ICC: "ICC (INDEC)",
  CAC: "Índice CAC",
  IPC: "IPC (INDEC)",
  ICL: "ICL (BCRA)",
};

/** Quién carga cada serie: la construcción, arquitectura; los de alquileres, el área comercial. */
export const ROLES_SERIE: Record<SerieIndice, readonly Rol[]> = {
  ICC: ROLES_ARQUITECTURA,
  CAC: ROLES_ARQUITECTURA,
  IPC: ROLES_COMERCIALES,
  ICL: ROLES_COMERCIALES,
};
export const seriesQueCarga = (rol: Rol) => SERIES_INDICE.filter((s) => ROLES_SERIE[s].includes(rol));

/** Un mes: AAAA-MM. */
export const PeriodoSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes AAAA-MM");
export type Periodo = z.infer<typeof PeriodoSchema>;

export const ValorIndiceSchema = z.object({
  serie: SerieIndiceSchema,
  periodo: PeriodoSchema,
  valor: z.number().positive().max(1_000_000_000),
});
export type ValorIndice = z.infer<typeof ValorIndiceSchema>;
export const ValorIndiceEntradaSchema = ValorIndiceSchema.pick({ valor: true }).strict();

export const TipoCambioSchema = z.object({
  fecha: FechaSchema,
  /** Pesos por cada dólar. */
  ars_por_usd: z.number().positive().max(1_000_000_000),
});
export type TipoCambio = z.infer<typeof TipoCambioSchema>;
export const TipoCambioEntradaSchema = TipoCambioSchema.pick({ ars_por_usd: true }).strict();

export const IndicesSchema = z.object({
  valores: z.array(ValorIndiceSchema),
  tipos_cambio: z.array(TipoCambioSchema),
});
export type Indices = z.infer<typeof IndicesSchema>;

// ---------------------------------------------------------------------------
// Presupuesto: versiones con rubros e ítems

export const UNIDADES = ["m2", "m3", "ml", "u", "kg", "gl", "h"] as const;
export const UnidadSchema = z.enum(UNIDADES);
export type Unidad = z.infer<typeof UnidadSchema>;
export const ETIQUETA_UNIDAD: Record<Unidad, string> = {
  m2: "m²",
  m3: "m³",
  ml: "ml",
  u: "u",
  kg: "kg",
  gl: "gl",
  h: "h",
};

/**
 * Identificador estable de un rubro o ítem entre versiones (lo pone el servidor y se copia en cada versión
 * nueva): así se comparan versiones aunque se cambie el nombre, y los gastos del Sprint 6 se asocian al rubro.
 */
export const RefSchema = z.string().regex(/^[\w-]{1,40}$/);

export const ItemEntradaSchema = z
  .object({
    ref: RefSchema.optional(),
    descripcion: texto(200).min(1),
    unidad: UnidadSchema,
    cantidad: z.number().nonnegative().max(1_000_000_000),
    /** Precios unitarios en la moneda de la versión. */
    precio_materiales: Importe,
    precio_mano_obra: Importe,
  })
  .strict();
export type ItemEntrada = z.infer<typeof ItemEntradaSchema>;

export const RubroEntradaSchema = z
  .object({
    ref: RefSchema.optional(),
    nombre: texto(120).min(1),
    items: z.array(ItemEntradaSchema).max(200),
  })
  .strict();
export type RubroEntrada = z.infer<typeof RubroEntradaSchema>;

export const ContenidoVersionSchema = z
  .object({
    moneda: MonedaSchema,
    /** Fecha de los precios. */
    fecha: FechaSchema,
    tipo_cambio: TipoCambioSchema.strict().nullable(),
    gastos_generales_pct: Porcentaje,
    iva_pct: Porcentaje,
    notas: vacioANull(texto(2000)),
    rubros: z.array(RubroEntradaSchema).max(60),
  })
  .strict();
export type ContenidoVersion = z.infer<typeof ContenidoVersionSchema>;

/** Guardar un borrador: se manda la revisión leída (bloqueo optimista, 409 si otra persona guardó antes). */
export const GuardarVersionSchema = ContenidoVersionSchema.extend({ revision: z.number().int().positive() });

export const PLANTILLAS_PRESUPUESTO = ["vivienda", "vacia"] as const;
export const PlantillaPresupuestoSchema = z.enum(PLANTILLAS_PRESUPUESTO);
export type PlantillaPresupuesto = z.infer<typeof PlantillaPresupuestoSchema>;
export const ETIQUETA_PLANTILLA: Record<PlantillaPresupuesto, string> = {
  vivienda: "Vivienda (rubros habituales)",
  vacia: "Vacío",
};

export const NuevoPresupuestoSchema = z
  .object({
    titulo: texto(120).min(1),
    moneda: MonedaSchema,
    plantilla: PlantillaPresupuestoSchema,
  })
  .strict();
export type NuevoPresupuesto = z.infer<typeof NuevoPresupuestoSchema>;

/** Cómo se actualizan los precios al copiar una versión (cada forma es una estrategia en la API). */
export const ActualizacionSchema = z.discriminatedUnion("tipo", [
  z
    .object({
      tipo: z.literal("indice"),
      serie: SerieIndiceSchema,
      desde: PeriodoSchema,
      hasta: PeriodoSchema,
    })
    .strict(),
  z.object({ tipo: z.literal("porcentaje"), porcentaje: z.number().gt(-100).max(1000) }).strict(),
]);
export type Actualizacion = z.infer<typeof ActualizacionSchema>;

export const NuevaVersionSchema = z
  .object({ desde: z.number().int().positive(), actualizacion: ActualizacionSchema.nullable() })
  .strict();
export type NuevaVersion = z.infer<typeof NuevaVersionSchema>;

/**
 * borrador → enviado (queda fija: para cambiarla se hace una versión nueva) → aprobado | rechazado.
 * Un enviado puede volver a borrador si se mandó por error.
 */
export const ESTADOS_VERSION = ["borrador", "enviado", "aprobado", "rechazado"] as const;
export const EstadoVersionSchema = z.enum(ESTADOS_VERSION);
export type EstadoVersion = z.infer<typeof EstadoVersionSchema>;
export const ETIQUETA_ESTADO_VERSION: Record<EstadoVersion, string> = {
  borrador: "Borrador",
  enviado: "Enviado al cliente",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
};

export const CambioEstadoVersionSchema = z
  .object({
    revision: z.number().int().positive(),
    estado: EstadoVersionSchema,
    fecha: FechaSchema,
    /** Por ejemplo, cómo aprobó el cliente ("por WhatsApp", "firmado en el estudio"). */
    nota: vacioANull(texto(300)),
  })
  .strict();
export type CambioEstadoVersion = z.infer<typeof CambioEstadoVersionSchema>;

// ---------------------------------------------------------------------------
// Lo que devuelve la API

export const ItemCalculadoSchema = z.object({
  ref: RefSchema,
  descripcion: z.string(),
  unidad: UnidadSchema,
  cantidad: z.number(),
  precio_materiales: z.number(),
  precio_mano_obra: z.number(),
  precio_unitario: z.number(),
  subtotal: z.number(),
});
export type ItemCalculado = z.infer<typeof ItemCalculadoSchema>;

export const RubroCalculadoSchema = z.object({
  ref: RefSchema,
  nombre: z.string(),
  items: z.array(ItemCalculadoSchema),
  materiales: z.number(),
  mano_obra: z.number(),
  total: z.number(),
  /** Porcentaje del costo directo. */
  incidencia: z.number(),
});
export type RubroCalculado = z.infer<typeof RubroCalculadoSchema>;

export const TotalesVersionSchema = z.object({
  materiales: z.number(),
  mano_obra: z.number(),
  costo_directo: z.number(),
  gastos_generales: z.number(),
  subtotal: z.number(),
  iva: z.number(),
  total: z.number(),
  /** El total en la otra moneda, con el tipo de cambio de la versión (null si no tiene). */
  equivalente: DineroSchema.nullable(),
});
export type TotalesVersion = z.infer<typeof TotalesVersionSchema>;

export const OrigenVersionSchema = z.object({
  desde: z.number().int().positive(),
  actualizacion: ActualizacionSchema.nullable(),
  /** Factor aplicado a los precios (1 si se copió sin actualizar). */
  factor: z.number(),
});
export type OrigenVersion = z.infer<typeof OrigenVersionSchema>;

export const VersionResumenSchema = z.object({
  numero: z.number().int().positive(),
  estado: EstadoVersionSchema,
  moneda: MonedaSchema,
  fecha: FechaSchema,
  total: z.number(),
  creada_el: z.iso.datetime({ offset: true }),
  enviada_el: FechaSchema.nullable(),
  respondida_el: FechaSchema.nullable(),
});
export type VersionResumen = z.infer<typeof VersionResumenSchema>;

export const VersionDetalleSchema = VersionResumenSchema.extend({
  revision: z.number().int().positive(),
  tipo_cambio: TipoCambioSchema.nullable(),
  gastos_generales_pct: z.number(),
  iva_pct: z.number(),
  notas: z.string().nullable(),
  rubros: z.array(RubroCalculadoSchema),
  totales: TotalesVersionSchema,
  origen: OrigenVersionSchema.nullable(),
  creada_por: z.string(),
  estado_nota: z.string().nullable(),
  estado_por: z.string().nullable(),
});
export type VersionDetalle = z.infer<typeof VersionDetalleSchema>;

export const PresupuestoSchema = z.object({
  id: Id,
  proyecto: z.object({ id: Id, nombre: z.string() }),
  titulo: z.string(),
  creado_el: z.iso.datetime({ offset: true }),
  /** De la más nueva a la más vieja. */
  versiones: z.array(VersionResumenSchema),
});
export type Presupuesto = z.infer<typeof PresupuestoSchema>;
export const ListaPresupuestosSchema = z.array(PresupuestoSchema);

const LadoComparado = z.object({
  cantidad: z.number(),
  precio_unitario: z.number(),
  subtotal: z.number(),
});

export const ComparacionSchema = z.object({
  a: VersionResumenSchema,
  b: VersionResumenSchema,
  /** Moneda en la que se muestran los dos lados (la de la versión b). */
  moneda: MonedaSchema,
  /** Si hubo que pasar la versión a a la moneda de b, con qué tipo de cambio. */
  conversion: TipoCambioSchema.nullable(),
  rubros: z.array(
    z.object({
      ref: RefSchema,
      nombre: z.string(),
      a: z.number().nullable(),
      b: z.number().nullable(),
      diferencia: z.number(),
      variacion_pct: z.number().nullable(),
      items: z.array(
        z.object({
          ref: RefSchema,
          descripcion: z.string(),
          unidad: UnidadSchema,
          a: LadoComparado.nullable(),
          b: LadoComparado.nullable(),
          diferencia: z.number(),
        }),
      ),
    }),
  ),
  totales: z.object({
    a: z.number(),
    b: z.number(),
    diferencia: z.number(),
    variacion_pct: z.number().nullable(),
  }),
});
export type Comparacion = z.infer<typeof ComparacionSchema>;

// ---------------------------------------------------------------------------
// Cálculo (función pura). Lo usan la API, que siempre recalcula, y el panel, para mostrar los totales al editar.

export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

type ItemParaCalcular = Omit<ItemEntrada, "ref"> & { ref?: string };
type RubroParaCalcular = { ref?: string; nombre: string; items: ItemParaCalcular[] };
type VersionParaCalcular = {
  moneda: Moneda;
  tipo_cambio: TipoCambio | null;
  gastos_generales_pct: number;
  iva_pct: number;
  rubros: RubroParaCalcular[];
};

export function calcularPresupuesto(v: VersionParaCalcular): {
  rubros: RubroCalculado[];
  totales: TotalesVersion;
} {
  const rubros = v.rubros.map((r) => {
    const items = r.items.map((i) => {
      const precio_unitario = redondear(i.precio_materiales + i.precio_mano_obra);
      return {
        ref: i.ref ?? "",
        descripcion: i.descripcion,
        unidad: i.unidad,
        cantidad: i.cantidad,
        precio_materiales: i.precio_materiales,
        precio_mano_obra: i.precio_mano_obra,
        precio_unitario,
        subtotal: redondear(i.cantidad * precio_unitario),
      };
    });
    const materiales = redondear(items.reduce((s, i) => s + i.cantidad * i.precio_materiales, 0));
    const mano_obra = redondear(items.reduce((s, i) => s + i.cantidad * i.precio_mano_obra, 0));
    return {
      ref: r.ref ?? "",
      nombre: r.nombre,
      items,
      materiales,
      mano_obra,
      total: redondear(items.reduce((s, i) => s + i.subtotal, 0)),
      incidencia: 0,
    };
  });
  const costo_directo = redondear(rubros.reduce((s, r) => s + r.total, 0));
  for (const r of rubros) r.incidencia = costo_directo > 0 ? redondear((r.total / costo_directo) * 100) : 0;
  const gastos_generales = redondear((costo_directo * v.gastos_generales_pct) / 100);
  const subtotal = redondear(costo_directo + gastos_generales);
  const iva = redondear((subtotal * v.iva_pct) / 100);
  const total = redondear(subtotal + iva);
  const tc = v.tipo_cambio;
  return {
    rubros,
    totales: {
      materiales: redondear(rubros.reduce((s, r) => s + r.materiales, 0)),
      mano_obra: redondear(rubros.reduce((s, r) => s + r.mano_obra, 0)),
      costo_directo,
      gastos_generales,
      subtotal,
      iva,
      total,
      equivalente: tc ? convertir(total, v.moneda, tc) : null,
    },
  };
}

/** Pasa un monto a la otra moneda con un tipo de cambio. */
export function convertir(monto: number, de: Moneda, tc: TipoCambio): { monto: number; moneda: Moneda } {
  return de === "USD"
    ? { monto: redondear(monto * tc.ars_por_usd), moneda: "ARS" }
    : { monto: redondear(monto / tc.ars_por_usd), moneda: "USD" };
}
