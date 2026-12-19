import type { Propiedad } from "@asociados/shared";
import type { z } from "zod";
import type { LoteoPublicado } from "../dominio/busquedas.ts";

export interface Turno {
  rol: "persona" | "asistente";
  texto: string;
}

/** Una herramienta de solo lectura que el modelo puede llamar. Los argumentos se validan con `esquema`. */
export interface Herramienta {
  nombre: string;
  descripcion: string;
  esquema: z.ZodObject;
  ejecutar(argumentos: unknown): Promise<unknown>;
}

export interface PedidoAlModelo {
  sistema: string;
  historial: Turno[];
  mensaje: string;
  herramientas: Herramienta[];
  /** Cuántas rondas de herramientas puede hacer antes de tener que contestar. */
  pasosMaximos: number;
  senal: AbortSignal;
}

/**
 * Puerto hacia el modelo de lenguaje (LangChain + NVIDIA en infraestructura). Devuelve el texto de la respuesta en
 * partes, a medida que se genera; las herramientas las llama él.
 */
export interface ModeloAsistente {
  responder(pedido: PedidoAlModelo): AsyncIterable<string>;
}

export interface Conversacion {
  id: string;
  turnos: Turno[];
  mensajes: number;
  propiedades_vistas: { id: number; titulo: string }[];
  lotes_vistos: string[];
}

/** Las conversaciones duran poco (memoria con vencimiento): no guardan datos personales. */
export interface RepositorioConversaciones {
  obtener(id: string): Promise<Conversacion | null>;
  guardar(c: Conversacion): Promise<void>;
}

/** Lo publicado en el sitio. */
export interface FuentePublicada {
  propiedades(): Promise<Propiedad[]>;
  loteos(): Promise<LoteoPublicado[]>;
}

/** Tope de mensajes al modelo por día (la API gratis de NVIDIA tiene límite). */
export interface TopeDiario {
  consumir(dia: string): boolean;
}
