import type { EventoChat } from "@asociados/shared";
import type { FastifyInstance } from "fastify";
import type { ResponderChat } from "../aplicacion/responderChat.ts";

/** Por IP: alcanza para conversar, no para usar el chat como API gratis. */
const LIMITE_CHAT = { rateLimit: { max: 12, timeWindow: "1 minute" } };

/** Un evento SSE: `event: <tipo>` y `data: <json en una línea>`. */
export const aSSE = (evento: EventoChat) => `event: ${evento.tipo}\ndata: ${JSON.stringify(evento)}\n\n`;

export function rutasAsistente(responder: ResponderChat) {
  return async (app: FastifyInstance) => {
    app.post("/api/chat", { config: LIMITE_CHAT }, async (request, reply) => {
      // Valida antes de abrir el stream: un pedido mal armado recibe un 400 común.
      // Las fallas del modelo se registran sin el texto de la conversación (solo tipo, estado y mensaje del error).
      const eventos = await responder.preparar(request.body, (error) => {
        const e = error as { name?: string; status?: number; message?: string };
        request.log.warn(
          { falla: { nombre: e.name, estado: e.status, mensaje: e.message?.slice(0, 200) } },
          "asistente sin respuesta del modelo",
        );
      });
      reply.hijack();
      const salida = reply.raw;
      salida.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex",
        "x-accel-buffering": "no",
      });
      const iterador = eventos[Symbol.asyncIterator]();
      let cerrado = false;
      salida.on("close", () => {
        cerrado = true;
        void iterador.return?.();
      });
      try {
        while (!cerrado) {
          const { value, done } = await iterador.next();
          if (done || cerrado) break;
          salida.write(aSSE(value));
        }
      } catch (error) {
        request.log.error({ err: error }, "falla del asistente");
        if (!cerrado)
          salida.write(aSSE({ tipo: "error", mensaje: "Algo salió mal. Escribinos por WhatsApp." }));
      }
      salida.end();
    });
  };
}
