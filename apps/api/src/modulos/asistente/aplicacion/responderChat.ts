import { randomUUID } from "node:crypto";
import {
  MAXIMO_MENSAJES_CONVERSACION,
  MensajeChatSchema,
  mensajeWhatsAppAsistente,
  type EventoChat,
} from "@asociados/shared";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import { Hallazgos, herramientasDelAsistente } from "./herramientas.ts";
import { PROMPT_SISTEMA, TEXTO_LIMITE_CONVERSACION, TEXTO_SIN_SERVICIO } from "./prompt.ts";
import type {
  Conversacion,
  FuentePublicada,
  ModeloAsistente,
  RepositorioConversaciones,
  TopeDiario,
} from "./puertos.ts";

export const PASOS_MAXIMOS = 8;
export const SEGUNDOS_MAXIMOS = 45;
/** Turnos que se le mandan al modelo como contexto (los más nuevos). */
const TURNOS_DE_CONTEXTO = 12;
const MAXIMO_TARJETAS = 6;

export interface DependenciasAsistente {
  /** null si no hay modelo configurado (sin NVIDIA_API_KEY): el chat deriva a WhatsApp. */
  modelo: ModeloAsistente | null;
  conversaciones: RepositorioConversaciones;
  fuente: FuentePublicada;
  tope: TopeDiario;
  reloj: Reloj;
  segundosMaximos?: number;
}

/**
 * Un mensaje de la persona y la respuesta en eventos. La validación pasa antes del primer evento (un 400 normal);
 * después, pase lo que pase, la respuesta termina con el WhatsApp y `fin`: el chat nunca queda colgado.
 */
export class ResponderChat {
  constructor(private readonly d: DependenciasAsistente) {}

  /** `alFallar`: para registrar la falla del modelo (sin el texto de la conversación). */
  async preparar(entrada: unknown, alFallar?: (error: unknown) => void): Promise<AsyncIterable<EventoChat>> {
    const { conversacion: id, mensaje } = validar(MensajeChatSchema, entrada);
    const guardada = id ? await this.d.conversaciones.obtener(id) : null;
    const c: Conversacion = guardada ?? {
      id: randomUUID(),
      turnos: [],
      mensajes: 0,
      propiedades_vistas: [],
      lotes_vistos: [],
    };
    return this.responder(c, mensaje, alFallar);
  }

  private async *responder(
    c: Conversacion,
    mensaje: string,
    alFallar?: (error: unknown) => void,
  ): AsyncGenerator<EventoChat> {
    const hoy = fechaEnArgentina(this.d.reloj.ahora());
    const cierre = (): EventoChat[] => [
      { tipo: "whatsapp", mensaje: mensajeWhatsAppAsistente(c.propiedades_vistas, c.lotes_vistos) },
      { tipo: "fin", conversacion: c.id },
    ];

    if (c.mensajes >= MAXIMO_MENSAJES_CONVERSACION) {
      yield { tipo: "texto", texto: TEXTO_LIMITE_CONVERSACION };
      yield* cierre();
      return;
    }
    c.mensajes += 1;
    if (!this.d.modelo || !this.d.tope.consumir(hoy)) {
      await this.d.conversaciones.guardar(c);
      yield { tipo: "texto", texto: TEXTO_SIN_SERVICIO };
      yield* cierre();
      return;
    }

    const hallazgos = new Hallazgos();
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), (this.d.segundosMaximos ?? SEGUNDOS_MAXIMOS) * 1000);
    let respuesta = "";
    try {
      for await (const parte of this.d.modelo.responder({
        sistema: PROMPT_SISTEMA,
        historial: c.turnos.slice(-TURNOS_DE_CONTEXTO),
        mensaje,
        herramientas: herramientasDelAsistente(this.d.fuente, hoy, hallazgos),
        pasosMaximos: PASOS_MAXIMOS,
        senal: control.signal,
      })) {
        if (!parte) continue;
        respuesta += parte;
        yield { tipo: "texto", texto: parte };
      }
    } catch (error) {
      alFallar?.(error);
      const aviso = respuesta ? `\n\n${TEXTO_SIN_SERVICIO}` : TEXTO_SIN_SERVICIO;
      respuesta += aviso;
      yield { tipo: "texto", texto: aviso };
    } finally {
      clearTimeout(reloj);
    }
    if (!respuesta.trim()) {
      respuesta = TEXTO_SIN_SERVICIO;
      yield { tipo: "texto", texto: respuesta };
    }

    const tarjetas = [...hallazgos.propiedades.values()].slice(0, MAXIMO_TARJETAS);
    if (tarjetas.length > 0) yield { tipo: "propiedades", propiedades: tarjetas };
    const lotes = [...hallazgos.lotes.values()];
    if (lotes.length > 0) {
      yield { tipo: "lotes", lotes: lotes.map(({ propiedad_id, lote_id }) => ({ propiedad_id, lote_id })) };
    }

    for (const t of tarjetas) {
      if (!c.propiedades_vistas.some((p) => p.id === t.id)) {
        c.propiedades_vistas.push({ id: t.id, titulo: t.titulo });
      }
    }
    for (const l of lotes) if (!c.lotes_vistos.includes(l.etiqueta)) c.lotes_vistos.push(l.etiqueta);
    c.propiedades_vistas = c.propiedades_vistas.slice(-6);
    c.lotes_vistos = c.lotes_vistos.slice(-10);
    c.turnos = [
      ...c.turnos,
      { rol: "persona" as const, texto: mensaje },
      { rol: "asistente" as const, texto: respuesta },
    ].slice(-2 * MAXIMO_MENSAJES_CONVERSACION);
    await this.d.conversaciones.guardar(c);
    yield* cierre();
  }
}
