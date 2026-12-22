import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  EventoChatSchema,
  ListaPropiedadesSchema,
  MAXIMO_MENSAJES_CONVERSACION,
  type EventoChat,
} from "@asociados/shared";
import { AIMessageChunk } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import type {
  Herramienta,
  ModeloAsistente,
  PedidoAlModelo,
} from "../src/modulos/asistente/aplicacion/puertos.ts";
import { TEXTO_SIN_SERVICIO } from "../src/modulos/asistente/aplicacion/prompt.ts";
import {
  buscarLotes,
  buscarPropiedades,
  comparar,
  verPropiedad,
} from "../src/modulos/asistente/dominio/busquedas.ts";
import {
  FiltroDePensamiento,
  ModeloLangChain,
  type ModeloDeChat,
} from "../src/modulos/asistente/infraestructura/langchain.ts";
import {
  ConversacionesEnMemoria,
  TopeDiarioEnMemoria,
} from "../src/modulos/asistente/infraestructura/memoria.ts";
import { numerosCitados, numerosPermitidos } from "../src/scripts/asistenteDePrueba.ts";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

const propiedades = ListaPropiedadesSchema.parse(
  JSON.parse(await readFile(join(import.meta.dirname, "..", "datos-ejemplo", "propiedades.json"), "utf8")),
);

describe("búsquedas del asistente", () => {
  it("nunca devuelve lo vendido ni lo alquilado", () => {
    const todo = buscarPropiedades(propiedades, { limite: 6 });
    expect(todo.total).toBe(10);
    const ids = propiedades
      .filter((p) => p.estado === "vendido" || p.estado === "alquilado")
      .map((p) => p.id);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(verPropiedad(propiedades, id).encontrada).toBe(false);
      expect(comparar(propiedades, [id, 3]).no_encontradas).toEqual([id]);
    }
  });

  it("filtra por operación, precio, moneda, dormitorios y zona, de menor a mayor precio", () => {
    const r = buscarPropiedades(propiedades, { operacion: "venta", moneda: "USD", precio_max: 100000 });
    expect(r.resultados.map((p) => p.precio?.monto)).toEqual([73000, 75000, 95000]);
    expect(buscarPropiedades(propiedades, { zona: "pueblo belgrano" }).resultados.map((p) => p.id)).toEqual([
      3,
    ]);
    const alquileres = buscarPropiedades(propiedades, { operacion: "alquiler", dormitorios_min: 2 });
    expect(alquileres.resultados.map((p) => p.id)).toEqual([9, 10]);
    expect(buscarPropiedades(propiedades, { operacion: "venta", precio_max: 1000 }).total).toBe(0);
  });

  it("los lotes vendidos no salen y una reserva vencida cuenta como disponible", () => {
    const base = { id: "M1-L01", manzana: "1", lote: 1, superficie_m2: 500, anillos: [] };
    const loteo = {
      propiedad: propiedades[0]!,
      loteo: {
        datos: {
          nombre: "Loteo de prueba",
          localidad: "Gualeguaychú",
          altura_referencia_m: 30,
          panoramas: [],
          calles: [],
          credito_calles: "",
          presentacion: { modo: "mapa" as const, video: null },
        },
        lotes: [
          { ...base, precio_usd: 30000, estado: "vendido" as const, reserva_vence_el: null },
          {
            ...base,
            id: "M1-L02",
            lote: 2,
            precio_usd: 20000,
            estado: "reservado" as const,
            reserva_vence_el: "2026-12-01",
          },
          {
            ...base,
            id: "M1-L03",
            lote: 3,
            precio_usd: 25000,
            estado: "reservado" as const,
            reserva_vence_el: "2027-01-01",
          },
        ],
      },
    };
    const r = buscarLotes([loteo], {}, HOY);
    expect(r.resultados.map((l) => [l.lote_id, l.estado])).toEqual([
      ["M1-L02", "disponible"],
      ["M1-L03", "reservado"],
    ]);
    expect(buscarLotes([loteo], { estado: "disponible", loteo: "prueba" }, HOY).total).toBe(1);
    expect(buscarLotes([loteo], { loteo: "otro" }, HOY).total).toBe(0);
  });
});

/** Modelo de LangChain falso: cada llamada a `stream` devuelve la siguiente respuesta guionada. */
function modeloFalso(guion: (AIMessageChunk[] | Error)[], llamadas: { conHerramientas: boolean }[] = []) {
  let i = 0;
  const ejecutar = (conHerramientas: boolean) => ({
    async stream() {
      llamadas.push({ conHerramientas });
      const paso = guion[i++];
      if (!paso) throw new Error("sin guion");
      if (paso instanceof Error) throw paso;
      return (async function* () {
        yield* paso;
      })();
    },
  });
  const m: ModeloDeChat = { ...ejecutar(false), bindTools: () => ejecutar(true) };
  return m;
}
const texto = (...partes: string[]) => partes.map((p) => new AIMessageChunk({ content: p }));
const llamada = (name: string, args: object, id = "c1") =>
  new AIMessageChunk({ content: "", tool_calls: [{ name, args, id, type: "tool_call" }] });

const pedido = (herramientas: Herramienta[], pasosMaximos = 8): PedidoAlModelo => ({
  sistema: "sistema",
  historial: [{ rol: "persona", texto: "hola" }],
  mensaje: "busco casa",
  herramientas,
  pasosMaximos,
  senal: new AbortController().signal,
});
const juntar = async (it: AsyncIterable<string>) => {
  let s = "";
  for await (const x of it) s += x;
  return s;
};

describe("ciclo de LangChain", () => {
  const recibidos: unknown[] = [];
  const herramienta: Herramienta = {
    nombre: "buscar_propiedades",
    descripcion: "",
    esquema: z.object({ operacion: z.string() }),
    async ejecutar(a) {
      recibidos.push(a);
      if ((a as { operacion: string }).operacion === "romper") throw new Error("mal");
      return { total: 1 };
    },
  };

  it("llama a la herramienta, le pasa el resultado y escribe la respuesta", async () => {
    const llamadas: { conHerramientas: boolean }[] = [];
    const m = new ModeloLangChain(["a"], () =>
      modeloFalso(
        [[llamada("buscar_propiedades", { operacion: "venta" })], texto("Encontré ", "una.")],
        llamadas,
      ),
    );
    expect(await juntar(m.responder(pedido([herramienta])))).toBe("Encontré una.");
    expect(recibidos.at(-1)).toEqual({ operacion: "venta" });
    expect(llamadas).toEqual([{ conHerramientas: true }, { conHerramientas: true }]);
  });

  it("si el primer modelo falla antes de escribir, usa el siguiente", async () => {
    const usados: string[] = [];
    const m = new ModeloLangChain(["caido", "sano"], (nombre) => {
      usados.push(nombre);
      return modeloFalso(nombre === "caido" ? [new Error("429")] : [texto("Hola")]);
    });
    expect(await juntar(m.responder(pedido([])))).toBe("Hola");
    expect(usados).toEqual(["caido", "sano"]);
    const todos = new ModeloLangChain(["a", "b"], () => modeloFalso([new Error("caído")]));
    await expect(juntar(todos.responder(pedido([])))).rejects.toThrow("caído");
  });

  it("con el tope de pasos, la última vuelta va sin herramientas; una herramienta que falla no corta", async () => {
    const llamadas: { conHerramientas: boolean }[] = [];
    const m = new ModeloLangChain(["a"], () =>
      modeloFalso(
        [
          [llamada("buscar_propiedades", { operacion: "romper" })],
          [llamada("no_existe", {})],
          texto("Listo."),
        ],
        llamadas,
      ),
    );
    expect(await juntar(m.responder(pedido([herramienta], 2)))).toBe("Listo.");
    expect(llamadas.map((l) => l.conHerramientas)).toEqual([true, true, false]);
  });

  it("no muestra el razonamiento <think>, aunque la etiqueta llegue partida", () => {
    const f = new FiltroDePensamiento();
    const salida = ["<thi", "nk>pienso", " mucho</th", "ink>Hola", " <", "b>vos</b>"]
      .map((x) => f.pasar(x))
      .join("");
    expect(salida + f.terminar()).toBe("Hola <b>vos</b>");
  });
});

/** Lee la respuesta SSE como lista de eventos validados. */
function eventos(cuerpo: string): EventoChat[] {
  return cuerpo
    .split("\n\n")
    .filter(Boolean)
    .map((bloque) => {
      const [evento, data] = bloque.split("\n");
      const e = EventoChatSchema.parse(JSON.parse(data!.replace(/^data: /, "")));
      expect(evento).toBe(`event: ${e.tipo}`);
      return e;
    });
}

describe("POST /api/chat", () => {
  /** Un modelo que busca casas en venta y lotes de hasta USD 25.000, y anota lo que recibe. */
  function modeloQueBusca(pedidos: PedidoAlModelo[]): ModeloAsistente {
    return {
      async *responder(p) {
        pedidos.push(p);
        const usar = (n: string, a: object) => p.herramientas.find((h) => h.nombre === n)!.ejecutar(a);
        await usar("buscar_propiedades", { operacion: "venta", tipo: "casa" });
        await usar("buscar_lotes", { precio_max_usd: 19500, limite: 2 });
        yield "Te muestro ";
        yield "opciones.";
      },
    };
  }

  it("responde en SSE: texto, tarjetas, lotes, WhatsApp y fin; la conversación sigue con su historial", async () => {
    const pedidos: PedidoAlModelo[] = [];
    const { app } = await crearAppDePrueba({ modeloAsistente: modeloQueBusca(pedidos) });
    const r = await app.inject({
      method: "POST",
      url: "/api/chat",
      payload: { conversacion: null, mensaje: "Busco casa" },
    });
    expect(r.statusCode).toBe(200);
    expect(r.headers["content-type"]).toContain("text/event-stream");
    expect(r.headers["cache-control"]).toBe("no-store");
    const e = eventos(r.body);
    expect(e.map((x) => x.tipo)).toEqual(["texto", "texto", "propiedades", "lotes", "whatsapp", "fin"]);
    const tarjetas = e.find((x) => x.tipo === "propiedades")!;
    expect(tarjetas.tipo === "propiedades" && tarjetas.propiedades.map((p) => p.id)).toEqual([3, 1]); // la casa y el loteo de los lotes
    const lotes = e.find((x) => x.tipo === "lotes")!;
    expect(lotes.tipo === "lotes" && lotes.lotes.every((l) => l.propiedad_id === 1)).toBe(true);
    const whatsapp = e.find((x) => x.tipo === "whatsapp")!;
    expect(whatsapp.tipo === "whatsapp" && whatsapp.mensaje).toMatch(
      /\(ref\. 3\).*\(ref\. 1\).*Lotes: M\d+-L\d+ \(Loteo de ejemplo\)/,
    );

    const fin = e.at(-1)!;
    const id = fin.tipo === "fin" ? fin.conversacion : "";
    await app.inject({
      method: "POST",
      url: "/api/chat",
      payload: { conversacion: id, mensaje: "¿Y más barata?" },
    });
    expect(pedidos[1]!.historial).toEqual([
      { rol: "persona", texto: "Busco casa" },
      { rol: "asistente", texto: "Te muestro opciones." },
    ]);
    expect(pedidos[1]!.mensaje).toBe("¿Y más barata?");
  });

  it("valida el pedido antes de abrir el stream", async () => {
    const { app } = await crearAppDePrueba();
    for (const payload of [
      { conversacion: null, mensaje: "" },
      { conversacion: null, mensaje: "x".repeat(501) },
      { conversacion: "no-es-uuid", mensaje: "hola" },
      { conversacion: null, mensaje: "hola", extra: 1 },
    ]) {
      const r = await app.inject({ method: "POST", url: "/api/chat", payload });
      expect(r.statusCode).toBe(400);
    }
  });

  it("sin modelo, con el modelo caído o pasado el tope: deriva a WhatsApp y nunca queda colgado", async () => {
    const sinModelo = await crearAppDePrueba();
    const r = await sinModelo.app.inject({
      method: "POST",
      url: "/api/chat",
      payload: { conversacion: null, mensaje: "hola" },
    });
    expect(eventos(r.body).map((x) => x.tipo)).toEqual(["texto", "whatsapp", "fin"]);
    expect(eventos(r.body)[0]).toEqual({ tipo: "texto", texto: TEXTO_SIN_SERVICIO });

    const caido: ModeloAsistente = {
      // eslint-disable-next-line require-yield
      async *responder() {
        throw new Error("503");
      },
    };
    const conFalla = await crearAppDePrueba({ modeloAsistente: caido });
    const r2 = await conFalla.app.inject({
      method: "POST",
      url: "/api/chat",
      payload: { conversacion: null, mensaje: "hola" },
    });
    expect(eventos(r2.body).map((x) => x.tipo)).toEqual(["texto", "whatsapp", "fin"]);

    const tope = new TopeDiarioEnMemoria(1);
    expect([tope.consumir(HOY), tope.consumir(HOY), tope.consumir("2026-12-17")]).toEqual([
      true,
      false,
      true,
    ]);
  });

  it(`corta a los ${MAXIMO_MENSAJES_CONVERSACION} mensajes por conversación`, async () => {
    const { contenedor } = await crearAppDePrueba({
      modeloAsistente: {
        async *responder() {
          yield "ok";
        },
      },
    });
    let id: string | null = null;
    let ultimo: EventoChat[] = [];
    for (let i = 0; i <= MAXIMO_MENSAJES_CONVERSACION; i++) {
      ultimo = [];
      for await (const e of await contenedor.asistente.preparar({ conversacion: id, mensaje: `m${i}` })) {
        ultimo.push(e);
      }
      const fin = ultimo.at(-1)!;
      id = fin.tipo === "fin" ? fin.conversacion : null;
    }
    expect(ultimo[0]).toMatchObject({ tipo: "texto", texto: expect.stringContaining("límite") });
  });

  it("limita los pedidos por IP", async () => {
    const { app } = await crearAppDePrueba();
    const estados: number[] = [];
    for (let i = 0; i < 13; i++) {
      const r = await app.inject({
        method: "POST",
        url: "/api/chat",
        payload: { conversacion: null, mensaje: "hola" },
      });
      estados.push(r.statusCode);
    }
    expect(estados.slice(0, 12).every((x) => x === 200)).toBe(true);
    expect(estados[12]).toBe(429);
  });

  it("las conversaciones vencen y hay un máximo", async () => {
    let ahora = 0;
    const repo = new ConversacionesEnMemoria(() => ahora, 1000, 2);
    const c = (id: string) => ({ id, turnos: [], mensajes: 1, propiedades_vistas: [], lotes_vistos: [] });
    await repo.guardar(c("a"));
    await repo.guardar(c("b"));
    await repo.guardar(c("c"));
    expect(await repo.obtener("a")).toBeNull();
    expect(await repo.obtener("c")).not.toBeNull();
    ahora = 5000;
    expect(await repo.obtener("c")).toBeNull();
  });
});

describe("set de evaluación", () => {
  it("tiene 30 preguntas sobre los datos de ejemplo y nunca espera lo vendido o alquilado", async () => {
    const set = JSON.parse(
      await readFile(join(import.meta.dirname, "../evaluacion/asistente.json"), "utf8"),
    ) as {
      excluir_siempre: number[];
      preguntas: { pregunta: string; ids?: number[]; herramientas?: string[] }[];
    };
    expect(set.preguntas).toHaveLength(30);
    const { app } = await crearAppDePrueba();
    const publicadas = (await app.inject({ url: "/api/propiedades" })).json() as {
      id: number;
      estado: string;
    }[];
    const disponibles = new Set(
      publicadas.filter((p) => p.estado !== "vendido" && p.estado !== "alquilado").map((p) => p.id),
    );
    for (const id of set.excluir_siempre) expect(disponibles.has(id)).toBe(false);
    const herramientas = ["buscar_propiedades", "buscar_lotes", "ver_propiedad", "comparar"];
    for (const p of set.preguntas) {
      for (const id of p.ids ?? []) expect(disponibles.has(id), p.pregunta).toBe(true);
      for (const h of p.herramientas ?? []) expect(herramientas, p.pregunta).toContain(h);
    }
    await app.close();
  });

  it("detecta precios y superficies que no salen de las herramientas", () => {
    expect(numerosCitados("El lote cuesta US$ 19.500 y tiene 300 m². Otro, USD 21,000.")).toEqual([
      19500, 300, 21000,
    ]);
    const permitidos = numerosPermitidos('{"precio_usd":19500,"superficie_m2":300.4}', "hasta 40 mil");
    expect(numerosCitados("US$ 19.500, 300 m² y hasta $ 40.000").filter((n) => !permitidos.has(n))).toEqual(
      [],
    );
    expect(numerosCitados("Sale US$ 25.000").filter((n) => !permitidos.has(n))).toEqual([25000]);
    expect(numerosCitados("USD 73 000 y 95 m²")).toEqual([73000, 95]);
  });
});
