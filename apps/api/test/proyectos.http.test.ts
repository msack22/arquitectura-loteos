import { LineaDeTiempoSchema, ProyectoDetalleSchema, type Rol } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { cargarProyectoEjemplo } from "../src/datosEjemplo.ts";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

const CLIENTE = {
  tipo: "cliente",
  nombre: "Cliente de prueba",
  telefono: "0000 000000",
  email: "",
  cuit: "00-00000000-0",
  notas: "",
};

const proyecto = (clienteId: number) => ({
  nombre: "Casa en el lote 5",
  cliente_id: clienteId,
  ubicacion: { tipo: "lote", propiedad_id: 1, lote_id: "M1-L05" },
  tipo_obra: "vivienda",
  superficie_m2: 140,
  estado: "activo",
  honorario_total: { monto: 12000, moneda: "USD" },
  notas: null,
});

async function preparar(rol: Rol = "arquitectura") {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar(rol);
  const pedir = (
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    url: string,
    payload?: Record<string, unknown>,
  ) => prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
  return { ...prueba, sesion, pedir };
}

describe("contactos", () => {
  it("arquitectura los carga y los ve; ventas y clientes no", async () => {
    const { app, pedir, ingresar } = await preparar();
    const creado = await pedir("POST", "/api/panel/contactos", CLIENTE);
    expect(creado.statusCode).toBe(201);
    // Los campos vacíos quedan en null y el CUIT se guarda sin guiones.
    expect(creado.json()).toMatchObject({ id: 1, email: null, notas: null, cuit: "00000000000" });
    expect((await pedir("GET", "/api/panel/contactos")).json()).toHaveLength(1);

    for (const rol of ["ventas", "cliente"] as const) {
      const { cookie } = await ingresar(rol);
      expect((await app.inject({ url: "/api/panel/contactos", headers: { cookie } })).statusCode).toBe(403);
    }
    expect((await app.inject({ url: "/api/panel/contactos" })).statusCode).toBe(401);
    await app.close();
  });

  it("valida email, teléfono y CUIT sin repetir lo enviado", async () => {
    const { app, pedir } = await preparar();
    const mal = await pedir("POST", "/api/panel/contactos", {
      ...CLIENTE,
      email: "no-es-un-email",
      telefono: "llamar <script>",
      cuit: "123",
    });
    expect(mal.statusCode).toBe(400);
    expect(mal.json().mensaje).toBe("Revisá: telefono, email, cuit.");
    expect(mal.body).not.toContain("script");
    await app.close();
  });
});

describe("proyectos", () => {
  it("se carga completo: etapas, honorarios, cobros, hitos y línea de tiempo", async () => {
    const { app, pedir } = await preparar();
    const cliente = (await pedir("POST", "/api/panel/contactos", CLIENTE)).json();
    const creado = await pedir("POST", "/api/panel/proyectos", proyecto(cliente.id));
    expect(creado.statusCode).toBe(201);
    let p = ProyectoDetalleSchema.parse(creado.json());
    expect(p.etapas.map((e) => e.estado)).toEqual(Array(6).fill("pendiente"));
    expect(p).toMatchObject({
      version: 1,
      etapa_actual: "croquis",
      cliente: { nombre: "Cliente de prueba" },
    });

    const etapa = await pedir("PATCH", `/api/panel/proyectos/${p.id}/etapas/croquis`, {
      version: p.version,
      estado: "en_curso",
      honorario: { tipo: "porcentaje", porcentaje: 10 },
      fin_previsto_el: "2027-01-15",
    });
    expect(etapa.statusCode).toBe(200);
    p = ProyectoDetalleSchema.parse(etapa.json());
    expect(p.etapas[0]).toMatchObject({
      estado: "en_curso",
      inicio_el: HOY,
      honorario_calculado: { monto: 1200 },
    });

    const cobro = await pedir("POST", `/api/panel/proyectos/${p.id}/cobros`, {
      version: p.version,
      etapa: "croquis",
      fecha: HOY,
      monto: 1000,
      moneda: "USD",
      medio: "transferencia",
      nota: "",
    });
    expect(cobro.statusCode).toBe(200);
    p = ProyectoDetalleSchema.parse(cobro.json());
    expect(p.totales).toEqual({ honorarios: { USD: 1200 }, cobrado: { USD: 1000 }, saldo: { USD: 200 } });
    expect(p.cobros[0]).toMatchObject({ registrado_por: "Persona arquitectura", nota: null });

    const demas = await pedir("POST", `/api/panel/proyectos/${p.id}/cobros`, {
      version: p.version,
      etapa: "croquis",
      fecha: HOY,
      monto: 500,
      moneda: "USD",
      medio: "efectivo",
      nota: null,
    });
    expect(demas.statusCode).toBe(422);
    expect(demas.json().mensaje).toMatch(/supera el saldo/);

    const hito = await pedir("POST", `/api/panel/proyectos/${p.id}/hitos`, {
      fecha: "2026-12-20",
      titulo: "Reunión con el cliente",
      detalle: null,
    });
    expect(hito.statusCode).toBe(200);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${p.id}/linea-de-tiempo`)).json(),
    );
    expect(linea.map((e) => e.tipo)).toEqual([
      "proyecto_creado",
      "etapa_iniciada",
      "cobro",
      "hito",
      "etapa_prevista",
    ]);
    expect(linea.at(-2)).toMatchObject({ titulo: "Reunión con el cliente", futuro: true });

    const lista = (await pedir("GET", "/api/panel/proyectos")).json();
    expect(lista).toEqual([expect.objectContaining({ id: p.id, etapa_actual: "croquis", estado: "activo" })]);
    await app.close();
  });

  it("rechaza un cambio basado en una versión vieja (409)", async () => {
    const { app, pedir } = await preparar();
    const cliente = (await pedir("POST", "/api/panel/contactos", CLIENTE)).json();
    const p = (await pedir("POST", "/api/panel/proyectos", proyecto(cliente.id))).json();
    const primero = await pedir("PUT", `/api/panel/proyectos/${p.id}`, {
      ...proyecto(cliente.id),
      version: 1,
      nombre: "A",
    });
    expect(primero.json().version).toBe(2);
    const segundo = await pedir("PUT", `/api/panel/proyectos/${p.id}`, {
      ...proyecto(cliente.id),
      version: 1,
      nombre: "B",
    });
    expect(segundo.statusCode).toBe(409);
    const etapa = await pedir("PATCH", `/api/panel/proyectos/${p.id}/etapas/croquis`, {
      version: 1,
      estado: "en_curso",
    });
    expect(etapa.statusCode).toBe(409);
    await app.close();
  });

  it("exige un cliente real y un lote que exista", async () => {
    const { app, pedir } = await preparar();
    const proveedor = (await pedir("POST", "/api/panel/contactos", { ...CLIENTE, tipo: "proveedor" })).json();
    const conProveedor = await pedir("POST", "/api/panel/proyectos", proyecto(proveedor.id));
    expect(conProveedor.statusCode).toBe(422);
    const cliente = (await pedir("POST", "/api/panel/contactos", CLIENTE)).json();
    const sinLote = await pedir("POST", "/api/panel/proyectos", {
      ...proyecto(cliente.id),
      ubicacion: { tipo: "lote", propiedad_id: 1, lote_id: "Z-99" },
    });
    expect(sinLote.statusCode).toBe(422);
    expect(sinLote.json().mensaje).toBe("Ese lote no existe en el loteo elegido.");
    expect((await pedir("GET", "/api/panel/proyectos/999")).statusCode).toBe(404);
    expect((await pedir("PATCH", "/api/panel/proyectos/1/etapas/otra", { version: 1 })).statusCode).toBe(400);
    await app.close();
  });

  it("ventas no ve proyectos; solo administración anula cobros; los cambios piden CSRF", async () => {
    const { app, contenedor, ingresar } = await preparar();
    await cargarProyectoEjemplo(contenedor.proyectos, contenedor.contactos.guardar, HOY);
    const ventas = await ingresar("ventas");
    expect(
      (await app.inject({ url: "/api/panel/proyectos", headers: { cookie: ventas.cookie } })).statusCode,
    ).toBe(403);

    const arquitectura = await ingresar("arquitectura");
    const detalle = (
      await app.inject({ url: "/api/panel/proyectos/1", headers: { cookie: arquitectura.cookie } })
    ).json();
    const cobroId = detalle.cobros[0].id;
    const url = `/api/panel/proyectos/1/cobros/${cobroId}`;
    expect((await app.inject({ method: "DELETE", url, headers: arquitectura.cabeceras })).statusCode).toBe(
      403,
    );

    const admin = await ingresar("admin");
    expect((await app.inject({ method: "DELETE", url, headers: { cookie: admin.cookie } })).statusCode).toBe(
      403,
    );
    const anulado = await app.inject({ method: "DELETE", url, headers: admin.cabeceras });
    expect(anulado.statusCode).toBe(200);
    expect(anulado.json().cobros.map((c: { id: number }) => c.id)).not.toContain(cobroId);
    expect((await app.inject({ method: "DELETE", url, headers: admin.cabeceras })).statusCode).toBe(404);
    await app.close();
  });

  it("el proyecto de ejemplo queda con etapas, cobros e hitos", async () => {
    const { app, contenedor, pedir } = await preparar();
    await cargarProyectoEjemplo(contenedor.proyectos, contenedor.contactos.guardar, HOY);
    const p = ProyectoDetalleSchema.parse((await pedir("GET", "/api/panel/proyectos/1")).json());
    expect(p.etapa_actual).toBe("anteproyecto");
    expect(p.totales).toEqual({ honorarios: { USD: 12000 }, cobrado: { USD: 2200 }, saldo: { USD: 9800 } });
    expect(p.hitos).toHaveLength(2);
    await app.close();
  });
});
