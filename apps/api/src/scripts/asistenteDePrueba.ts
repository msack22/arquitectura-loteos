// Ayudas para probar el asistente contra el modelo real (scripts de evaluación). Siempre con los datos de ejemplo en
// memoria: nunca toca la base. La clave sale de .env y no se imprime.
import type { EventoChat } from "@asociados/shared";
import { cargarConfig, type Config } from "../config.ts";
import { crearContenedor } from "../contenedor.ts";
import type { ModeloAsistente, PedidoAlModelo } from "../modulos/asistente/aplicacion/puertos.ts";
import { crearChatOpenAI, ModeloLangChain } from "../modulos/asistente/infraestructura/langchain.ts";

export interface Llamada {
  herramienta: string;
  resultado: string;
}

/** Envuelve el modelo para anotar qué herramientas llamó y qué le devolvieron (para revisar los números). */
class ModeloQueAnota implements ModeloAsistente {
  llamadas: Llamada[] = [];
  constructor(private readonly modelo: ModeloAsistente) {}
  responder(p: PedidoAlModelo): AsyncIterable<string> {
    const herramientas = p.herramientas.map((h) => ({
      ...h,
      ejecutar: async (argumentos: unknown) => {
        const resultado = await h.ejecutar(argumentos);
        this.llamadas.push({ herramienta: h.nombre, resultado: JSON.stringify(resultado) });
        return resultado;
      },
    }));
    return this.modelo.responder({ ...p, herramientas });
  }
}

export function configDePrueba(): Config & { NVIDIA_API_KEY: string } {
  const config = cargarConfig({
    ...process.env,
    DATABASE_URL: "",
    NODE_ENV: "development",
    LOG_LEVEL: "silent",
  });
  if (!config.NVIDIA_API_KEY) {
    console.error("Falta NVIDIA_API_KEY en .env (y LLM_MODELOS). Ver .env.example.");
    process.exit(2);
  }
  return config as Config & { NVIDIA_API_KEY: string };
}

export interface Respuesta {
  texto: string;
  tarjetas: number[];
  lotes: string[];
  llamadas: Llamada[];
  error: string | null;
  segundos: number;
}

/** Un asistente con un solo modelo; `preguntar` arranca una conversación nueva cada vez. */
export async function asistenteCon(config: Config & { NVIDIA_API_KEY: string }, modelo: string) {
  const anotador = new ModeloQueAnota(
    new ModeloLangChain([modelo], crearChatOpenAI(config.NVIDIA_API_KEY, config.LLM_BASE_URL)),
  );
  const contenedor = crearContenedor(config, { modeloAsistente: anotador });
  await contenedor.preparar();

  return async function preguntar(mensaje: string): Promise<Respuesta> {
    anotador.llamadas = [];
    const inicio = Date.now();
    const r: Respuesta = { texto: "", tarjetas: [], lotes: [], llamadas: [], error: null, segundos: 0 };
    const eventos = await contenedor.asistente.preparar({ conversacion: null, mensaje }, (e) => {
      r.error = e instanceof Error ? e.message.slice(0, 200) : "falla del modelo";
    });
    for await (const e of eventos as AsyncIterable<EventoChat>) {
      if (e.tipo === "texto") r.texto += e.texto;
      else if (e.tipo === "propiedades") r.tarjetas = e.propiedades.map((p) => p.id);
      else if (e.tipo === "lotes") r.lotes = e.lotes.map((l) => l.lote_id);
    }
    r.llamadas = [...anotador.llamadas];
    r.segundos = Math.round((Date.now() - inicio) / 100) / 10;
    return r;
  };
}

/** Un número con miles separados por punto, coma o espacio ("19.500", "73 000") o sin separar ("300", "1,5"). */
const NUMERO = String.raw`\d{1,3}(?:[.,\s\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?`;

/** Números de precios y superficies en el texto ("US$ 19.500", "USD 73 000", "300 m²"), como enteros. */
export function numerosCitados(texto: string): number[] {
  const patron = new RegExp(
    String.raw`(?:US\$|USD|U\$S|\$)\s?(${NUMERO})|(${NUMERO})\s?(?:m²|m2|metros)`,
    "gi",
  );
  return [...texto.matchAll(patron)].map((m) => aEntero(m[1] ?? m[2] ?? "")).filter((n) => n > 0);
}

/** Todos los números que aparecen en un texto (resultados de herramientas, la pregunta), como enteros. */
export function numerosPermitidos(...textos: string[]): Set<number> {
  const permitidos = new Set<number>();
  for (const t of textos) {
    for (const m of t.matchAll(new RegExp(NUMERO, "g"))) {
      permitidos.add(aEntero(m[0]));
      permitidos.add(Math.round(Number(m[0].replace(/,/g, ""))));
    }
    for (const m of t.matchAll(/(\d+)\s*mil\b/gi)) permitidos.add(Number(m[1]) * 1000);
  }
  return permitidos;
}

/** "19.500" → 19500, "73 000" → 73000, "1.234,5" → 1235, "300" → 300. */
function aEntero(crudo: string): number {
  const decimal = /,(\d{1,2})$/.exec(crudo);
  const entero = crudo.replace(/,\d{1,2}$/, "").replace(/[.,\s\u00a0\u202f]/g, "");
  return Math.round(Number(entero) + (decimal ? Number(`0.${decimal[1]}`) : 0));
}

export const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
