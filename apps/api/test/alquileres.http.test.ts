import { AlquileresSchema, DetalleContratoSchema, type Rol } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { relojFijo } from "../src/compartido/reloj.ts";
import { crearContenedor } from "../src/contenedor.ts";
import { AlmacenamientoDePrueba, config, crearAppDePrueba, HOY } from "./ayudas.ts";

// HOY es 2026-12-16.
const datos = {
  propiedad_id: null,
  inmueble: "Calle Falsa 123, depto 2",
  locador: { nombre: "Locador de prueba", telefono: "", email: "" },
  locatario: { nombre: "Inquilina de prueba", telefono: "000 0000-0000", email: "inquilina@ejemplo.test" },
  garante: null,
  inicio_el: "2026-01-01",
  fin_el: "2028-12-31",
  moneda: "ARS",
  monto_inicial: 100000,
  dia_de_pago: 10,
  regimen: "dnu_70_2023",
  ajuste: { indice: "IPC", frecuencia_meses: 6, atraso_meses: 2 },
  notas: "",
};

async function preparar(rol: Rol = "ventas") {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar(rol);
  const pedir = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: object) =>
    prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
  return { ...prueba, pedir };
}

describe("alquileres por HTTP", () => {
  it("solo administración y ventas: sin sesión 401, arquitectura y cliente 403", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    expect((await app.inject({ method: "GET", url: "/api/panel/alquileres" })).statusCode).toBe(401);
    for (const rol of ["arquitectura", "cliente"] as Rol[]) {
      const s = await ingresar(rol);
      const r = await app.inject({ method: "GET", url: "/api/panel/alquileres", headers: s.cabeceras });
      expect(r.statusCode).toBe(403);
    }
    for (const rol of ["admin", "ventas"] as Rol[]) {
      const s = await ingresar(rol);
      const r = await app.inject({ method: "GET", url: "/api/panel/alquileres", headers: s.cabeceras });
      expect(r.statusCode).toBe(200);
      expect(AlquileresSchema.parse(r.json())).toEqual({ contratos: [], avisos: [] });
    }
  });

  it("valida el régimen, el índice y las fechas", async () => {
    const { pedir } = await preparar();
    const casos = [
      { ...datos, regimen: "ley_27551" },
      { ...datos, moneda: "USD" },
      { ...datos, fin_el: "2025-12-31" },
      { ...datos, fin_el: "2036-02-01" },
      { ...datos, propiedad_id: 99999 },
      { ...datos, extra: true },
    ];
    const respuestas = await Promise.all(casos.map((c) => pedir("POST", "/api/panel/alquileres", c)));
    expect(respuestas.map((r) => r.statusCode)).toEqual([400, 400, 400, 400, 422, 400]);
    expect(respuestas[0]!.json().mensaje).toBe("Revisá: ajuste.");
  });

  it("calcula el ajuste con los índices que carga ventas y lo avisa", async () => {
    const { pedir } = await preparar();
    // Ventas carga el IPC (no el ICC: ese es de arquitectura).
    expect((await pedir("PUT", "/api/panel/indices/ICC/2026-10", { valor: 1 })).statusCode).toBe(403);
    for (const [periodo, valor] of [
      ["2025-11", 100],
      ["2026-05", 112.5],
    ] as const) {
      expect((await pedir("PUT", `/api/panel/indices/IPC/${periodo}`, { valor })).statusCode).toBe(200);
    }
    const creado = await pedir("POST", "/api/panel/alquileres", datos);
    expect(creado.statusCode).toBe(201);
    const d = DetalleContratoSchema.parse(creado.json());
    expect(d.contrato.datos.locador).toEqual({ nombre: "Locador de prueba", telefono: null, email: null });
    expect(d.tramos.slice(0, 3).map((t) => [t.desde, t.monto])).toEqual([
      ["2026-01-01", 100000],
      ["2026-07-01", 112500],
      ["2027-01-01", null],
    ]);
    expect(d.proximo_ajuste).toMatchObject({
      desde: "2027-01-01",
      falta: { serie: "IPC", periodo: "2026-11" },
    });

    // Falta el IPC de noviembre: el aviso lo pide. Con el valor cargado, avisa el monto nuevo.
    let lista = AlquileresSchema.parse((await pedir("GET", "/api/panel/alquileres")).json());
    expect(lista.avisos.find((a) => a.tipo === "falta_indice")?.mensaje).toContain(
      "IPC de noviembre de 2026",
    );
    await pedir("PUT", "/api/panel/indices/IPC/2026-11", { valor: 120 });
    lista = AlquileresSchema.parse((await pedir("GET", "/api/panel/alquileres")).json());
    const ajuste = lista.avisos.find((a) => a.tipo === "ajuste");
    expect(ajuste).toMatchObject({ fecha: "2027-01-01", contrato_id: d.contrato.id });
    expect(ajuste!.whatsapp).toContain("https://wa.me/00000000000?text=");
    expect(lista.contratos).toEqual([
      expect.objectContaining({
        id: d.contrato.id,
        estado: "vigente",
        monto_actual: 112500,
        proximo_ajuste_el: "2027-01-01",
      }),
    ]);
    // 12 meses sin cobro registrado hasta hoy (diciembre vence el 10).
    expect(lista.avisos.find((a) => a.tipo === "cobro_atrasado")?.mensaje).toContain("Hay 12 meses");
  });

  it("cobros: uno por mes, dentro del contrato y no a futuro; con cobros se rescinde en lugar de borrar", async () => {
    const { pedir } = await preparar();
    const id = (await pedir("POST", "/api/panel/alquileres", datos)).json().contrato.id as number;
    const cobro = { periodo: "2026-12", fecha: HOY, monto: 112500, medio: "transferencia", nota: "" };
    const r = await pedir("POST", `/api/panel/alquileres/${id}/cobros`, cobro);
    expect(r.statusCode).toBe(201);
    const mes = DetalleContratoSchema.parse(r.json()).meses.find((m) => m.periodo === "2026-12");
    expect(mes).toMatchObject({
      estado: "cobrado",
      cobro: { monto: 112500, registrado_por: "Persona ventas" },
    });

    expect((await pedir("POST", `/api/panel/alquileres/${id}/cobros`, cobro)).statusCode).toBe(409);
    const fuera = await pedir("POST", `/api/panel/alquileres/${id}/cobros`, { ...cobro, periodo: "2025-12" });
    expect(fuera.json().mensaje).toBe("Ese mes no es parte del contrato.");
    const futuro = await pedir("POST", `/api/panel/alquileres/${id}/cobros`, {
      ...cobro,
      periodo: "2026-11",
      fecha: "2026-12-17",
    });
    expect(futuro.statusCode).toBe(422);

    expect((await pedir("DELETE", `/api/panel/alquileres/${id}`)).statusCode).toBe(409);
    const revision = (await pedir("GET", `/api/panel/alquileres/${id}`)).json().contrato.revision as number;
    const antes = await pedir("POST", `/api/panel/alquileres/${id}/rescindir`, {
      revision,
      fecha: "2026-11-15",
      motivo: "Se mudó",
    });
    expect(antes.json().error).toBe("cobros_posteriores");
    const rescindido = await pedir("POST", `/api/panel/alquileres/${id}/rescindir`, {
      revision,
      fecha: "2027-01-01",
      motivo: "Se mudó",
    });
    expect(rescindido.statusCode).toBe(200);
    expect(rescindido.json()).toMatchObject({ estado: "vigente", contrato: { revision: revision + 1 } });
    expect(rescindido.json().meses.at(-1).periodo).toBe("2026-12");
    // Revisión vieja: conflicto.
    const viejo = await pedir("PUT", `/api/panel/alquileres/${id}`, { revision, contrato: datos });
    expect(viejo.statusCode).toBe(409);

    const cobroId = rescindido.json().meses.at(-1).cobro.id as number;
    expect((await pedir("DELETE", `/api/panel/cobros-alquiler/${cobroId}`)).statusCode).toBe(200);
    expect((await pedir("DELETE", `/api/panel/cobros-alquiler/${cobroId}`)).statusCode).toBe(404);
    expect((await pedir("DELETE", `/api/panel/alquileres/${id}`)).statusCode).toBe(204);
    expect((await pedir("GET", `/api/panel/alquileres/${id}`)).statusCode).toBe(404);
  });

  it("guarda cambios con la revisión y puede apuntar a una propiedad publicada", async () => {
    const { pedir } = await preparar("admin");
    const propiedades = (await pedir("GET", "/api/propiedades")).json() as { id: number }[];
    const id = (await pedir("POST", "/api/panel/alquileres", datos)).json().contrato.id as number;
    const r = await pedir("PUT", `/api/panel/alquileres/${id}`, {
      revision: 1,
      contrato: { ...datos, propiedad_id: propiedades[0]!.id, ajuste: { indice: "ninguno" } },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({
      contrato: { revision: 2, datos: { propiedad_id: propiedades[0]!.id } },
    });
    expect(r.json().tramos).toHaveLength(1);
  });
});

describe("datos de ejemplo", () => {
  it("tres contratos con los tres tipos de aviso y sin datos personales reales", async () => {
    const contenedor = crearContenedor(config, {
      reloj: relojFijo(`${HOY}T15:00:00Z`),
      almacenamiento: new AlmacenamientoDePrueba(),
      almacenamientoObra: new AlmacenamientoDePrueba(),
    });
    await contenedor.preparar();
    const ventas = { id: 1, nombre: "Ventas", rol: "ventas" as const };
    const { contratos, avisos } = await contenedor.alquileres.ver.ejecutar(ventas);
    expect(contratos.map((c) => [c.indice, c.estado])).toEqual([
      ["fijo", "vigente"],
      ["ICL", "vigente"],
      ["IPC", "vigente"],
    ]);
    expect(avisos.map((a) => a.tipo).sort()).toEqual([
      "ajuste",
      "cobro_atrasado",
      "falta_indice",
      "vencimiento",
    ]);
    for (const c of contratos) {
      const d = await contenedor.alquileres.verContrato.ejecutar(ventas, c.id);
      expect(d.contrato.datos.locatario.telefono).toBe("000 0000-0000");
      expect(d.contrato.datos.inmueble).toContain("ejemplo");
    }
  });
});
