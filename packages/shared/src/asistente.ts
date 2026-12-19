import { z } from "zod";
import { MonedaSchema, OperacionSchema, TipoPropiedadSchema } from "./propiedades.ts";

// ---------------------------------------------------------------------------
// Asistente de búsqueda del sitio público (Sprint 10). Prompt y reglas: docs/prompts/asistente-de-busqueda.md.

export const MAXIMO_CARACTERES_MENSAJE = 500;
/** Mensajes de la persona por conversación; después se ofrece seguir por WhatsApp. */
export const MAXIMO_MENSAJES_CONVERSACION = 20;

export const IdConversacionSchema = z.uuid();

export const MensajeChatSchema = z
  .object({
    conversacion: IdConversacionSchema.nullable(),
    mensaje: z.string().trim().min(1).max(MAXIMO_CARACTERES_MENSAJE),
  })
  .strict();
export type MensajeChat = z.infer<typeof MensajeChatSchema>;

/** Tarjeta de una propiedad dentro del chat: solo datos publicados. */
export const TarjetaPropiedadSchema = z.object({
  id: z.number().int().positive(),
  titulo: z.string(),
  operacion: OperacionSchema,
  tipo: TipoPropiedadSchema,
  precio: z.object({ monto: z.number(), moneda: MonedaSchema }).nullable(),
  ubicacion: z.string(),
  url: z.string(),
  foto: z.string().nullable(),
});
export type TarjetaPropiedad = z.infer<typeof TarjetaPropiedadSchema>;

export const LoteMencionadoSchema = z.object({
  propiedad_id: z.number().int().positive(),
  lote_id: z.string(),
});
export type LoteMencionado = z.infer<typeof LoteMencionadoSchema>;

/** Eventos del endpoint POST /api/chat (SSE: `event: <tipo>` y `data: <json>`). */
export const EventoChatSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("texto"), texto: z.string() }),
  z.object({ tipo: z.literal("propiedades"), propiedades: z.array(TarjetaPropiedadSchema) }),
  z.object({ tipo: z.literal("lotes"), lotes: z.array(LoteMencionadoSchema) }),
  /** Mensaje armado para WhatsApp; el link lo arma el sitio con el número del estudio (config.js). */
  z.object({ tipo: z.literal("whatsapp"), mensaje: z.string() }),
  z.object({ tipo: z.literal("fin"), conversacion: IdConversacionSchema }),
  z.object({ tipo: z.literal("error"), mensaje: z.string() }),
]);
export type EventoChat = z.infer<typeof EventoChatSchema>;

/** El mensaje de WhatsApp con lo que se vio en el chat. */
export function mensajeWhatsAppAsistente(
  propiedades: { id: number; titulo: string }[],
  lotes: string[],
): string {
  const partes = ["Hola, vengo del asistente del sitio."];
  if (propiedades.length > 0) {
    partes.push(`Me interesan: ${propiedades.map((p) => `"${p.titulo}" (ref. ${p.id})`).join(", ")}.`);
  }
  if (lotes.length > 0) partes.push(`Lotes: ${lotes.join(", ")}.`);
  if (propiedades.length === 0 && lotes.length === 0) partes.push("Quiero hacer una consulta.");
  return partes.join(" ");
}

export const SUGERENCIAS_ASISTENTE = [
  "Busco terreno de hasta USD 40.000",
  "Casas en venta en Pueblo Belgrano",
  "Alquileres de 2 dormitorios",
] as const;
