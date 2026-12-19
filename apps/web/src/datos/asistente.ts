import { EventoChatSchema, type EventoChat, type LoteMencionado, type MensajeChat } from "@asociados/shared";
import { ErrorApi } from "./api";

/** Evento del navegador con los lotes que nombró el asistente: el mapa del loteo, si está abierto, los resalta. */
export const EVENTO_LOTES_ASISTENTE = "asistente:lotes";

export function avisarLotes(lotes: LoteMencionado[]) {
  window.dispatchEvent(new CustomEvent<LoteMencionado[]>(EVENTO_LOTES_ASISTENTE, { detail: lotes }));
}

/**
 * Manda un mensaje al asistente y va entregando los eventos SSE a medida que llegan. Lo que no valida contra el
 * esquema se descarta (nunca se muestra algo que no sea un evento conocido).
 */
export async function conversar(
  entrada: MensajeChat,
  alEvento: (e: EventoChat) => void,
  signal?: AbortSignal,
): Promise<void> {
  const respuesta = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(entrada),
    signal,
  });
  if (!respuesta.ok || !respuesta.body) {
    throw new ErrorApi(respuesta.status, "chat", "No pudimos conectar con el asistente.");
  }
  const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
  let pendiente = "";
  for (;;) {
    const { value, done } = await lector.read();
    if (value) pendiente += value;
    let corte: number;
    while ((corte = pendiente.indexOf("\n\n")) >= 0) {
      const bloque = pendiente.slice(0, corte);
      pendiente = pendiente.slice(corte + 2);
      const evento = leerBloque(bloque);
      if (evento) alEvento(evento);
    }
    if (done) return;
  }
}

function leerBloque(bloque: string): EventoChat | null {
  const data = bloque
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => l.slice(6))
    .join("\n");
  if (!data) return null;
  try {
    const r = EventoChatSchema.safeParse(JSON.parse(data));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
