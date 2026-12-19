import { z } from "zod";
import { FechaSchema } from "./lotes.ts";
import { ArchivoObraSchema } from "./obra.ts";
import { MonedaSchema } from "./propiedades.ts";

const Id = z.number().int().positive().max(2_147_483_647);
const texto = (max: number) => z.string().trim().max(max);
const vacioANull = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), esquema.nullable());
const Revision = z.number().int().positive();

// ---------------------------------------------------------------------------
// Plantillas de trámites: lo que pide cada municipio o ente. Se editan desde el panel (los requisitos cambian) y
// cada trámite de un proyecto copia la plantilla al crearse: si después se edita, los trámites ya creados no cambian.

export const PlantillaTramiteEntradaSchema = z
  .object({
    municipio: texto(80).min(1),
    nombre: texto(120).min(1),
    /** Quién lo resuelve: el municipio, el Colegio de Arquitectos, la distribuidora… */
    ente: texto(120).min(1),
    descripcion: vacioANull(texto(600)),
    requisitos: z.array(texto(200).min(1)).max(40),
    /** Si el trámite vence: cuántos días después de presentado (se propone al presentarlo y se puede cambiar). */
    vigencia_dias: z.number().int().min(1).max(3650).nullable(),
    activa: z.boolean(),
  })
  .strict();
export type PlantillaTramiteEntrada = z.infer<typeof PlantillaTramiteEntradaSchema>;

export const GuardarPlantillaTramiteSchema = PlantillaTramiteEntradaSchema.extend({
  revision: Revision,
}).strict();
export type GuardarPlantillaTramite = z.infer<typeof GuardarPlantillaTramiteSchema>;

export const PlantillaTramiteSchema = PlantillaTramiteEntradaSchema.extend({ id: Id, revision: Revision });
export type PlantillaTramite = z.infer<typeof PlantillaTramiteSchema>;
export const PlantillasTramiteSchema = z.array(PlantillaTramiteSchema);

// ---------------------------------------------------------------------------
// Trámites de un proyecto.

export const ESTADOS_TRAMITE = [
  "pendiente",
  "presentado",
  "observado",
  "aprobado",
  "rechazado",
  "no_corresponde",
] as const;
export const EstadoTramiteSchema = z.enum(ESTADOS_TRAMITE);
export type EstadoTramite = z.infer<typeof EstadoTramiteSchema>;
export const ETIQUETA_ESTADO_TRAMITE: Record<EstadoTramite, string> = {
  pendiente: "Pendiente",
  presentado: "Presentado",
  observado: "Observado",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
  no_corresponde: "No corresponde",
};

/** A dónde puede pasar cada estado. Los cierres se pueden deshacer (vuelven a presentado o a pendiente). */
export const TRANSICIONES_TRAMITE: Record<EstadoTramite, readonly EstadoTramite[]> = {
  pendiente: ["presentado", "no_corresponde"],
  presentado: ["observado", "aprobado", "rechazado", "pendiente"],
  observado: ["presentado", "rechazado"],
  aprobado: ["presentado"],
  rechazado: ["presentado"],
  no_corresponde: ["pendiente"],
};

/** Estados en los que el trámite ya no espera nada: sus vencimientos no avisan. */
export const tramiteCerrado = (e: EstadoTramite) =>
  e === "aprobado" || e === "rechazado" || e === "no_corresponde";

/** Días antes del vencimiento en que empieza a avisar. */
export const DIAS_AVISO_VENCIMIENTO = 15;

export const AVISOS_VENCIMIENTO = ["vencido", "por_vencer"] as const;
export type AvisoVencimiento = (typeof AVISOS_VENCIMIENTO)[number];
export const AvisoVencimientoSchema = z.enum(AVISOS_VENCIMIENTO);

export const RequisitoSchema = z.object({ texto: texto(200).min(1), listo: z.boolean() }).strict();
export type Requisito = z.infer<typeof RequisitoSchema>;

const TasaSchema = z
  .object({ moneda: MonedaSchema, monto: z.number().positive().max(1_000_000_000_000) })
  .strict();

/** Uno nuevo sale de una plantilla o se arma a mano (un trámite que no está en las plantillas). */
export const NuevoTramiteSchema = z.union([
  z.object({ plantilla_id: Id }).strict(),
  z.object({ municipio: texto(80).min(1), nombre: texto(120).min(1), ente: texto(120).min(1) }).strict(),
]);
export type NuevoTramite = z.infer<typeof NuevoTramiteSchema>;

export const GuardarTramiteSchema = z
  .object({
    revision: Revision,
    expediente: vacioANull(texto(80)),
    vence_el: FechaSchema.nullable(),
    tasa: TasaSchema.nullable(),
    tasa_pagada_el: FechaSchema.nullable(),
    requisitos: z.array(RequisitoSchema).max(40),
    documentos: z.array(ArchivoObraSchema).max(20),
    nota: vacioANull(texto(1000)),
  })
  .strict();
export type GuardarTramite = z.infer<typeof GuardarTramiteSchema>;

export const CambioEstadoTramiteSchema = z
  .object({
    revision: Revision,
    estado: EstadoTramiteSchema,
    fecha: FechaSchema,
    /** Por ejemplo, qué observó el municipio. */
    nota: vacioANull(texto(500)),
  })
  .strict();
export type CambioEstadoTramite = z.infer<typeof CambioEstadoTramiteSchema>;

export const PasoTramiteSchema = z.object({
  estado: EstadoTramiteSchema,
  fecha: FechaSchema,
  por: z.string(),
  nota: z.string().nullable(),
});
export type PasoTramite = z.infer<typeof PasoTramiteSchema>;

export const TramiteResumenSchema = z.object({
  id: Id,
  proyecto: z.object({ id: Id, nombre: z.string() }),
  municipio: z.string(),
  nombre: z.string(),
  ente: z.string(),
  estado: EstadoTramiteSchema,
  expediente: z.string().nullable(),
  vence_el: FechaSchema.nullable(),
  /** Solo si sigue abierto y vence en los próximos días (o ya venció). */
  aviso: AvisoVencimientoSchema.nullable(),
  requisitos_listos: z.number().int(),
  requisitos_total: z.number().int(),
});
export type TramiteResumen = z.infer<typeof TramiteResumenSchema>;
export const TramitesResumenSchema = z.array(TramiteResumenSchema);

export const TramiteSchema = TramiteResumenSchema.extend({
  plantilla_id: Id.nullable(),
  descripcion: z.string().nullable(),
  /** La vigencia de la plantilla: al presentarlo se propone `vence_el` = fecha + estos días. */
  vigencia_dias: z.number().int().nullable(),
  presentado_el: FechaSchema.nullable(),
  resuelto_el: FechaSchema.nullable(),
  tasa: TasaSchema.nullable(),
  tasa_pagada_el: FechaSchema.nullable(),
  requisitos: z.array(RequisitoSchema),
  documentos: z.array(ArchivoObraSchema),
  nota: z.string().nullable(),
  historial: z.array(PasoTramiteSchema),
  revision: Revision,
  creado_por: z.string(),
  creado_el: z.iso.datetime({ offset: true }),
});
export type Tramite = z.infer<typeof TramiteSchema>;

/** Para avisar: cuántos días faltan (negativo si ya venció). */
export function avisoDeVencimiento(
  estado: EstadoTramite,
  venceEl: string | null,
  hoy: string,
): AvisoVencimiento | null {
  if (!venceEl || tramiteCerrado(estado)) return null;
  const dias = diasEntre(hoy, venceEl);
  if (dias < 0) return "vencido";
  return dias <= DIAS_AVISO_VENCIMIENTO ? "por_vencer" : null;
}

/** Días de `desde` a `hasta` (fechas AAAA-MM-DD, sin horas). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

/** AAAA-MM-DD más `dias` días. */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}
