import { z } from "zod";

/**
 * Consultas (leads): se registra solo QUÉ se consultó y cuándo, nunca quién. El mensaje y el teléfono de la
 * persona quedan en WhatsApp. Así no se guardan datos personales (Ley 25.326, docs/SEGURIDAD.md).
 */
export const ORIGENES_CONSULTA = ["ficha", "lote", "general"] as const;
export const OrigenConsultaSchema = z.enum(ORIGENES_CONSULTA);
export type OrigenConsulta = z.infer<typeof OrigenConsultaSchema>;

export const ETIQUETA_ORIGEN_CONSULTA: Record<OrigenConsulta, string> = {
  ficha: "Ficha de propiedad",
  lote: "Lote de un loteo",
  general: "Botón general",
};

export const NuevaConsultaSchema = z
  .object({
    origen: OrigenConsultaSchema,
    propiedad_id: z.number().int().positive().optional(),
    lote_id: z.string().min(1).max(40).optional(),
  })
  .strict()
  .refine((c) => c.origen === "general" || c.propiedad_id !== undefined, "Falta la propiedad")
  .refine((c) => c.origen !== "lote" || c.lote_id !== undefined, "Falta el lote");
export type NuevaConsulta = z.infer<typeof NuevaConsultaSchema>;

export const ConsultaSchema = z.object({
  id: z.number().int().positive(),
  fecha: z.iso.datetime({ offset: true }),
  origen: OrigenConsultaSchema,
  propiedad_id: z.number().int().positive().nullable(),
  lote_id: z.string().max(40).nullable(),
});
export type Consulta = z.infer<typeof ConsultaSchema>;
export const ListaConsultasSchema = z.array(ConsultaSchema);
