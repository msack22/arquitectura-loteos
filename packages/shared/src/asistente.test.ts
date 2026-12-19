import { describe, expect, it } from "vitest";
import { EventoChatSchema, MensajeChatSchema, mensajeWhatsAppAsistente } from "./asistente.ts";

describe("asistente", () => {
  it("valida el mensaje: recorta, limita a 500 caracteres y no acepta campos de más", () => {
    expect(MensajeChatSchema.parse({ conversacion: null, mensaje: "  hola  " }).mensaje).toBe("hola");
    expect(MensajeChatSchema.safeParse({ conversacion: null, mensaje: "x".repeat(501) }).success).toBe(false);
    expect(MensajeChatSchema.safeParse({ conversacion: null, mensaje: "   " }).success).toBe(false);
    expect(MensajeChatSchema.safeParse({ conversacion: "no-uuid", mensaje: "hola" }).success).toBe(false);
    expect(MensajeChatSchema.safeParse({ conversacion: null, mensaje: "hola", rol: "admin" }).success).toBe(
      false,
    );
  });

  it("rechaza eventos desconocidos", () => {
    expect(EventoChatSchema.safeParse({ tipo: "html", html: "<b>" }).success).toBe(false);
    expect(EventoChatSchema.safeParse({ tipo: "texto", texto: "Hola" }).success).toBe(true);
  });

  it("arma el mensaje de WhatsApp con lo que se vio", () => {
    expect(mensajeWhatsAppAsistente([], [])).toBe(
      "Hola, vengo del asistente del sitio. Quiero hacer una consulta.",
    );
    expect(mensajeWhatsAppAsistente([{ id: 4, titulo: "Dúplex" }], ["M1-L05 (Loteo de ejemplo)"])).toBe(
      'Hola, vengo del asistente del sitio. Me interesan: "Dúplex" (ref. 4). Lotes: M1-L05 (Loteo de ejemplo).',
    );
  });
});
