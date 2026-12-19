import {
  AIMessage,
  AIMessageChunk,
  HumanMessage,
  SystemMessage,
  ToolMessage,
  type BaseMessage,
} from "@langchain/core/messages";
import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { concat } from "@langchain/core/utils/stream";
import { ChatOpenAI } from "@langchain/openai";
import type { Herramienta, ModeloAsistente, PedidoAlModelo } from "../aplicacion/puertos.ts";

/**
 * Todo lo de LangChain vive acá (docs/prompts/asistente-de-busqueda.md). Ciclo propio sobre `bindTools` en lugar de
 * `createAgent`: así se controla el tope de pasos, el corte por tiempo y qué texto sale, y se prueba sin red.
 */

type Opciones = { signal?: AbortSignal };
interface Ejecutable {
  stream(mensajes: BaseMessage[], opciones?: Opciones): Promise<AsyncIterable<AIMessageChunk>>;
}
/** Lo mínimo de un chat model de LangChain que usa el ciclo (ChatOpenAI lo cumple; las pruebas, uno falso). */
export interface ModeloDeChat extends Ejecutable {
  bindTools(herramientas: StructuredToolInterface[]): Ejecutable;
}

export class ModeloLangChain implements ModeloAsistente {
  /** `modelos`: en orden de preferencia; si uno falla antes de escribir, se prueba el siguiente. */
  constructor(
    private readonly modelos: string[],
    private readonly crear: (modelo: string) => ModeloDeChat,
  ) {}

  async *responder(p: PedidoAlModelo): AsyncGenerator<string> {
    let ultimoError: unknown = new Error("No hay modelos configurados");
    for (const nombre of this.modelos) {
      let escribio = false;
      try {
        for await (const parte of this.conModelo(this.crear(nombre), p)) {
          escribio = true;
          yield parte;
        }
        return;
      } catch (error) {
        if (escribio || p.senal.aborted) throw error;
        ultimoError = error;
      }
    }
    throw ultimoError;
  }

  private async *conModelo(modelo: ModeloDeChat, p: PedidoAlModelo): AsyncGenerator<string> {
    const porNombre = new Map(p.herramientas.map((h) => [h.nombre, h]));
    const conHerramientas = modelo.bindTools(p.herramientas.map(aTool));
    const mensajes: BaseMessage[] = [
      new SystemMessage(p.sistema),
      ...p.historial.map((t) => (t.rol === "persona" ? new HumanMessage(t.texto) : new AIMessage(t.texto))),
      new HumanMessage(p.mensaje),
    ];
    for (let paso = 0; paso <= p.pasosMaximos; paso++) {
      // En el último paso ya no se ofrecen herramientas: tiene que contestar con lo que tiene.
      const ejecutable = paso < p.pasosMaximos ? conHerramientas : modelo;
      const filtro = new FiltroDePensamiento();
      let acumulado: AIMessageChunk | undefined;
      for await (const parte of await ejecutable.stream(mensajes, { signal: p.senal })) {
        acumulado = acumulado ? concat(acumulado, parte) : parte;
        const texto = filtro.pasar(parte.text);
        if (texto) yield texto;
      }
      const resto = filtro.terminar();
      if (resto) yield resto;
      const llamadas = acumulado?.tool_calls ?? [];
      if (llamadas.length === 0 || paso === p.pasosMaximos) return;

      mensajes.push(new AIMessage({ content: acumulado!.content, tool_calls: llamadas }));
      for (const llamada of llamadas) {
        const h = porNombre.get(llamada.name);
        let contenido: string;
        try {
          if (!h) throw new Error("herramienta desconocida");
          contenido = JSON.stringify(await h.ejecutar(llamada.args));
        } catch {
          contenido = JSON.stringify({ error: "No se pudo usar la herramienta con esos datos." });
        }
        mensajes.push(new ToolMessage({ content: contenido, tool_call_id: llamada.id ?? llamada.name }));
      }
    }
  }
}

/** La herramienta para `bindTools`: solo nombre, descripción y esquema (la ejecuta el ciclo, validando). */
function aTool(h: Herramienta): StructuredToolInterface {
  return tool(async () => "", { name: h.nombre, description: h.descripcion, schema: h.esquema });
}

/**
 * Algunos modelos de razonamiento escriben `<think>…</think>` antes de la respuesta: eso no se muestra.
 * Se filtra en el streaming, aunque la etiqueta llegue partida en dos fragmentos.
 */
export class FiltroDePensamiento {
  private pendiente = "";
  private pensando = false;

  pasar(texto: string): string {
    this.pendiente += texto;
    let salida = "";
    for (;;) {
      const etiqueta = this.pensando ? "</think>" : "<think>";
      const i = this.pendiente.indexOf(etiqueta);
      if (i >= 0) {
        if (!this.pensando) salida += this.pendiente.slice(0, i);
        this.pendiente = this.pendiente.slice(i + etiqueta.length);
        this.pensando = !this.pensando;
        continue;
      }
      // Lo que podría ser el comienzo de una etiqueta se guarda para el próximo fragmento.
      const guardar = parcial(this.pendiente, etiqueta);
      const listo = this.pendiente.slice(0, this.pendiente.length - guardar);
      if (!this.pensando) salida += listo;
      this.pendiente = this.pendiente.slice(this.pendiente.length - guardar);
      return salida;
    }
  }

  terminar(): string {
    const resto = this.pensando ? "" : this.pendiente;
    this.pendiente = "";
    return resto;
  }
}

/** Cuántos caracteres del final de `texto` coinciden con el comienzo de `etiqueta`. */
function parcial(texto: string, etiqueta: string): number {
  for (let n = Math.min(etiqueta.length - 1, texto.length); n > 0; n--) {
    if (texto.endsWith(etiqueta.slice(0, n))) return n;
  }
  return 0;
}

/** El chat model real: NVIDIA NIM (o cualquier API compatible con OpenAI), por variables de entorno. */
export function crearChatOpenAI(apiKey: string, baseURL: string) {
  return (modelo: string): ModeloDeChat =>
    new ChatOpenAI({
      model: modelo,
      apiKey,
      configuration: { baseURL },
      temperature: 0.2,
      maxRetries: 1,
      timeout: 30_000,
      streamUsage: false,
      useResponsesApi: false,
    }) as unknown as ModeloDeChat;
}
