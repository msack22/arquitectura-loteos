import { z } from "zod";
import { FechaSchema } from "./lotes.ts";
import { PeriodoSchema } from "./presupuestos.ts";
import { MonedaSchema } from "./propiedades.ts";
import { MedioCobroSchema } from "./proyectos.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Revision = z.number().int().positive();
const Instante = z.iso.datetime({ offset: true });
const Importe = z.number().positive().max(1_000_000_000_000);

// ---------------------------------------------------------------------------
// Contratos de alquiler (Sprint 9). Desde el DNU 70/2023 el índice y la frecuencia del ajuste son de libre pacto;
// los contratos firmados antes siguen con la Ley 27.551 (ajuste anual por ICL). Ver PLAN-DE-DESARROLLO.md §2.4.

export const REGIMENES_ALQUILER = ["ley_27551", "dnu_70_2023"] as const;
export const RegimenAlquilerSchema = z.enum(REGIMENES_ALQUILER);
export type RegimenAlquiler = z.infer<typeof RegimenAlquilerSchema>;
export const ETIQUETA_REGIMEN: Record<RegimenAlquiler, string> = {
  ley_27551: "Ley 27.551 (ajuste anual por ICL)",
  dnu_70_2023: "DNU 70/2023 (libre pacto)",
};

export const INDICES_ALQUILER = ["ICL", "IPC", "fijo", "ninguno"] as const;
export type IndiceAlquiler = (typeof INDICES_ALQUILER)[number];
export const ETIQUETA_INDICE_ALQUILER: Record<IndiceAlquiler, string> = {
  ICL: "ICL (BCRA)",
  IPC: "IPC (INDEC)",
  fijo: "Porcentaje fijo",
  ninguno: "Sin ajuste",
};

const Frecuencia = z.number().int().min(1).max(12);
/**
 * Cuántos meses antes del ajuste está el último valor del índice que se usa. El IPC de un mes se publica a mitad del
 * mes siguiente: con 2, el ajuste del 1/4 usa la variación de noviembre a febrero.
 */
const Atraso = z.number().int().min(0).max(3);
export const ATRASO_SUGERIDO: Record<"ICL" | "IPC", number> = { ICL: 0, IPC: 2 };

export const AjusteAlquilerSchema = z.discriminatedUnion("indice", [
  z.object({ indice: z.literal("ICL"), frecuencia_meses: Frecuencia, atraso_meses: Atraso }).strict(),
  z.object({ indice: z.literal("IPC"), frecuencia_meses: Frecuencia, atraso_meses: Atraso }).strict(),
  z
    .object({
      indice: z.literal("fijo"),
      frecuencia_meses: Frecuencia,
      /** Por período: 10 = +10 % en cada ajuste. */
      porcentaje: z.number().gt(0).max(1000),
    })
    .strict(),
  z.object({ indice: z.literal("ninguno") }).strict(),
]);
export type AjusteAlquiler = z.infer<typeof AjusteAlquilerSchema>;

export const ParteSchema = z
  .object({
    nombre: texto(120).min(1, "Escribí el nombre"),
    telefono: vacioANull(texto(30).regex(/^[\d\s()+.-]{6,30}$/, "Teléfono no válido")),
    email: vacioANull(z.string().trim().toLowerCase().pipe(z.email().max(200))),
  })
  .strict();
export type Parte = z.infer<typeof ParteSchema>;

export const MAXIMO_MESES_CONTRATO = 120;

export const DatosContratoSchema = z
  .object({
    /** La propiedad publicada, si el inmueble está cargado en el sitio. */
    propiedad_id: Id.nullable(),
    inmueble: texto(200).min(1, "Escribí la dirección del inmueble"),
    locador: ParteSchema,
    locatario: ParteSchema,
    garante: ParteSchema.nullable(),
    inicio_el: FechaSchema,
    fin_el: FechaSchema,
    moneda: MonedaSchema,
    monto_inicial: Importe,
    /** Día del mes en que vence el pago (hasta el 28 para que exista en todos los meses). */
    dia_de_pago: z.number().int().min(1).max(28),
    regimen: RegimenAlquilerSchema,
    ajuste: AjusteAlquilerSchema,
    notas: vacioANull(texto(2000)),
  })
  .strict()
  .refine((c) => c.fin_el > c.inicio_el, {
    message: "El contrato termina antes de empezar",
    path: ["fin_el"],
  })
  .refine((c) => c.fin_el <= sumarMeses(c.inicio_el, MAXIMO_MESES_CONTRATO), {
    message: "El contrato dura más de 10 años",
    path: ["fin_el"],
  })
  .refine(
    (c) => c.regimen !== "ley_27551" || (c.ajuste.indice === "ICL" && c.ajuste.frecuencia_meses === 12),
    {
      message: "Con la Ley 27.551 el ajuste es anual por ICL",
      path: ["ajuste"],
    },
  )
  .refine((c) => c.moneda === "ARS" || c.ajuste.indice === "ninguno" || c.ajuste.indice === "fijo", {
    message: "Un contrato en dólares no se ajusta por ICL ni IPC",
    path: ["ajuste"],
  });
export type DatosContrato = z.infer<typeof DatosContratoSchema>;

export const GuardarContratoSchema = z.object({ revision: Revision, contrato: DatosContratoSchema }).strict();
export const RescindirContratoSchema = z
  .object({ revision: Revision, fecha: FechaSchema, motivo: texto(300).min(1, "Escribí el motivo") })
  .strict();

export const ContratoSchema = z.object({
  id: Id,
  revision: Revision,
  datos: DatosContratoSchema,
  /** Terminó antes de tiempo. */
  rescision: z.object({ fecha: FechaSchema, motivo: z.string(), por: z.string() }).nullable(),
  creado_por: z.string(),
  creado_el: Instante,
});
export type Contrato = z.infer<typeof ContratoSchema>;

// ---------------------------------------------------------------------------
// Cobros: uno por mes de contrato. El monto queda como se cobró aunque después se corrija un índice.

export const NuevoCobroAlquilerSchema = z
  .object({
    periodo: PeriodoSchema,
    fecha: FechaSchema,
    monto: Importe,
    medio: MedioCobroSchema,
    nota: vacioANull(texto(300)),
  })
  .strict();
export type NuevoCobroAlquiler = z.infer<typeof NuevoCobroAlquilerSchema>;

export const CobroAlquilerSchema = NuevoCobroAlquilerSchema.safeExtend({
  id: Id,
  contrato_id: Id,
  registrado_por: z.string(),
  registrado_el: Instante,
});
export type CobroAlquiler = z.infer<typeof CobroAlquilerSchema>;

// ---------------------------------------------------------------------------
// Lo que calcula la API: el cuadro de ajustes, los meses con su cobro y los avisos.

const ValorUsado = z.object({ periodo: PeriodoSchema, valor: z.number() });

export const TramoAlquilerSchema = z.object({
  /** 0 es el monto inicial; 1, el primer ajuste. */
  numero: z.number().int().nonnegative(),
  desde: FechaSchema,
  hasta: FechaSchema,
  /** null si falta un valor del índice (y en los tramos que siguen). */
  monto: z.number().nullable(),
  coeficiente: z.number().nullable(),
  indices: z.object({ desde: ValorUsado, hasta: ValorUsado }).nullable(),
  /** El valor que hay que cargar para poder calcular este tramo. */
  falta: z.object({ serie: z.enum(["ICL", "IPC"]), periodo: PeriodoSchema }).nullable(),
});
export type TramoAlquiler = z.infer<typeof TramoAlquilerSchema>;

export const ESTADOS_MES_ALQUILER = ["cobrado", "atrasado", "a_vencer", "sin_monto"] as const;
export const MesAlquilerSchema = z.object({
  periodo: PeriodoSchema,
  vence_el: FechaSchema,
  monto: z.number().nullable(),
  estado: z.enum(ESTADOS_MES_ALQUILER),
  cobro: CobroAlquilerSchema.nullable(),
});
export type MesAlquiler = z.infer<typeof MesAlquilerSchema>;

export const TIPOS_AVISO_ALQUILER = ["ajuste", "falta_indice", "cobro_atrasado", "vencimiento"] as const;
export type TipoAvisoAlquiler = (typeof TIPOS_AVISO_ALQUILER)[number];
export const AvisoAlquilerSchema = z.object({
  tipo: z.enum(TIPOS_AVISO_ALQUILER),
  contrato_id: Id,
  inmueble: z.string(),
  fecha: FechaSchema,
  mensaje: z.string(),
  /** Link de WhatsApp con el mensaje para el inquilino (solo en los ajustes calculados, si tiene teléfono). */
  whatsapp: z.string().nullable(),
});
export type AvisoAlquiler = z.infer<typeof AvisoAlquilerSchema>;

export const ESTADOS_CONTRATO = ["por_empezar", "vigente", "terminado", "rescindido"] as const;
export type EstadoContrato = (typeof ESTADOS_CONTRATO)[number];
export const ETIQUETA_ESTADO_CONTRATO: Record<EstadoContrato, string> = {
  por_empezar: "Por empezar",
  vigente: "Vigente",
  terminado: "Terminado",
  rescindido: "Rescindido",
};

export const DetalleContratoSchema = z.object({
  contrato: ContratoSchema,
  estado: z.enum(ESTADOS_CONTRATO),
  monto_actual: z.number().nullable(),
  proximo_ajuste: TramoAlquilerSchema.nullable(),
  tramos: z.array(TramoAlquilerSchema),
  meses: z.array(MesAlquilerSchema),
  avisos: z.array(AvisoAlquilerSchema),
});
export type DetalleContrato = z.infer<typeof DetalleContratoSchema>;

export const ResumenContratoSchema = z.object({
  id: Id,
  inmueble: z.string(),
  locatario: z.string(),
  inicio_el: FechaSchema,
  fin_el: FechaSchema,
  moneda: MonedaSchema,
  indice: z.enum(INDICES_ALQUILER),
  estado: z.enum(ESTADOS_CONTRATO),
  monto_actual: z.number().nullable(),
  proximo_ajuste_el: FechaSchema.nullable(),
});
export type ResumenContrato = z.infer<typeof ResumenContratoSchema>;

export const AlquileresSchema = z.object({
  contratos: z.array(ResumenContratoSchema),
  avisos: z.array(AvisoAlquilerSchema),
});
export type Alquileres = z.infer<typeof AlquileresSchema>;

// ---------------------------------------------------------------------------
// Fechas por mes

const dosDigitos = (n: number) => String(n).padStart(2, "0");
const diasDelMes = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

/** AAAA-MM-DD más `meses` meses. Si el día no existe en el mes de llegada, queda en el último (31/1 + 1 = 28/2). */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split("-").map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + meses;
  const anio = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(Math.min(d, diasDelMes(anio, mes)))}`;
}

/** AAAA-MM más `meses` meses (puede ser negativo). */
export function sumarMesesAPeriodo(periodo: string, meses: number): string {
  return sumarMeses(`${periodo}-01`, meses).slice(0, 7);
}

/** Mensaje para el inquilino con el monto nuevo. */
export function mensajeAjusteAlquiler(a: {
  nombre: string;
  inmueble: string;
  desde: string;
  monto: string;
  indice: string;
}): string {
  const [anio, mes, dia] = a.desde.split("-");
  return (
    `Hola ${a.nombre}, te escribimos de Asociados. Desde el ${dia}/${mes}/${anio} el alquiler de ${a.inmueble} ` +
    `pasa a ${a.monto} (ajuste por ${a.indice}). Cualquier duda, escribinos.`
  );
}
