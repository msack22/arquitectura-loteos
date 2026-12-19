import {
  ComparacionSchema,
  LineaDeTiempoSchema,
  ListaPresupuestosSchema,
  PresupuestoSchema,
  VersionDetalleSchema,
  type Rol,
  type VersionDetalle,
} from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { cargarPresupuestoEjemplo, cargarProyectoEjemplo } from "../src/datosEjemplo.ts";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

async function preparar(rol: Rol = "arquitectura") {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar(rol);
  const pedir = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>) =>
    prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
  const cliente = (
    await pedir("POST", "/api/panel/contactos", {
      tipo: "cliente",
      nombre: "Cliente de prueba",
      telefono: null,
      email: null,
      cuit: null,
      notas: null,
    })
  ).json();
  const proyecto = (
    await pedir("POST", "/api/panel/proyectos", {
      nombre: "Casa de prueba",
      cliente_id: cliente.id,
      ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
      tipo_obra: "vivienda",
      superficie_m2: null,
      estado: "activo",
      honorario_total: null,
      notas: null,
    })
  ).json();
  return { ...prueba, sesion, pedir, proyectoId: proyecto.id as number };
}

/** El contenido de una versión, para mandarlo de vuelta al guardar. */
const contenido = (v: VersionDetalle) => ({
  revision: v.revision,
  moneda: v.moneda,
  fecha: v.fecha,
  tipo_cambio: v.tipo_cambio,
  gastos_generales_pct: v.gastos_generales_pct,
  iva_pct: v.iva_pct,
  notas: v.notas,
  rubros: v.rubros.map((r) => ({
    ref: r.ref,
    nombre: r.nombre,
    items: r.items.map((i) => ({
      ref: i.ref,
      descripcion: i.descripcion,
      unidad: i.unidad,
      cantidad: i.cantidad,
      precio_materiales: i.precio_materiales,
      precio_mano_obra: i.precio_mano_obra,
    })),
  })),
});

describe("presupuestos", () => {
  it("solo administración y arquitectura; sin sesión, 401", async () => {
    const { app, pedir, ingresar, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/presupuestos`;
    expect((await pedir("GET", url)).json()).toEqual([]);
    for (const rol of ["ventas", "cliente"] as const) {
      const { cookie } = await ingresar(rol);
      expect((await app.inject({ url, headers: { cookie } })).statusCode).toBe(403);
    }
    expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await pedir("GET", "/api/panel/proyectos/999/presupuestos")).statusCode).toBe(404);
    await app.close();
  });

  it("flujo completo: plantilla, borrador, envío, versión actualizada por ICC, comparación, PDF y aprobación", async () => {
    const { app, pedir, proyectoId } = await preparar();
    const creado = await pedir("POST", `/api/panel/proyectos/${proyectoId}/presupuestos`, {
      titulo: "Obra completa",
      moneda: "ARS",
      plantilla: "vivienda",
    });
    expect(creado.statusCode).toBe(201);
    const p = PresupuestoSchema.parse(creado.json());
    expect(p.versiones).toMatchObject([{ numero: 1, estado: "borrador", total: 0, fecha: HOY }]);
    const base = `/api/panel/presupuestos/${p.id}`;

    const v1 = VersionDetalleSchema.parse((await pedir("GET", `${base}/versiones/1`)).json());
    expect(v1.rubros).toHaveLength(15);
    expect(new Set(v1.rubros.flatMap((r) => [r.ref, ...r.items.map((i) => i.ref)])).size).toBe(
      v1.rubros.reduce((s, r) => s + 1 + r.items.length, 0),
    );

    // Borrador: solo la mampostería con precios, más un rubro nuevo sin referencia.
    const datos = contenido(v1);
    datos.gastos_generales_pct = 10;
    datos.rubros = [
      {
        ...datos.rubros[4]!,
        items: [
          { ...datos.rubros[4]!.items[1]!, cantidad: 100, precio_materiales: 1000, precio_mano_obra: 500 },
        ],
      },
      {
        nombre: "Pileta",
        items: [
          {
            descripcion: "Pileta de hormigón",
            unidad: "gl",
            cantidad: 1,
            precio_materiales: 50_000,
            precio_mano_obra: 0,
          },
        ],
      } as (typeof datos.rubros)[number],
    ];
    const guardado = await pedir("PUT", `${base}/versiones/1`, datos);
    expect(guardado.statusCode).toBe(200);
    const g = VersionDetalleSchema.parse(guardado.json());
    expect(g.revision).toBe(2);
    expect(g.totales).toMatchObject({ costo_directo: 200_000, gastos_generales: 20_000, total: 220_000 });
    expect(g.rubros[1]!.ref).toMatch(/^[\w-]+$/);
    // La misma revisión otra vez: otra persona guardó antes.
    expect((await pedir("PUT", `${base}/versiones/1`, datos)).statusCode).toBe(409);

    const enviado = await pedir("POST", `${base}/versiones/1/estado`, {
      revision: 2,
      estado: "enviado",
      fecha: HOY,
      nota: null,
    });
    expect(enviado.json()).toMatchObject({ estado: "enviado", enviada_el: HOY, revision: 3 });
    // Una versión enviada no se edita.
    const cerrada = await pedir("PUT", `${base}/versiones/1`, { ...contenido(g), revision: 3 });
    expect(cerrada.statusCode).toBe(409);
    expect(cerrada.json().error).toBe("version_cerrada");

    // Sin el ICC cargado no se puede actualizar.
    const icc = { tipo: "indice", serie: "ICC", desde: "2026-10", hasta: "2026-11" };
    const sinIndice = await pedir("POST", `${base}/versiones`, { desde: 1, actualizacion: icc });
    expect(sinIndice.statusCode).toBe(422);
    expect(sinIndice.json().mensaje).toContain("ICC de 2026-10");
    await pedir("PUT", "/api/panel/indices/ICC/2026-10", { valor: 100 });
    await pedir("PUT", "/api/panel/indices/ICC/2026-11", { valor: 105 });
    await pedir("PUT", "/api/panel/tipos-de-cambio/2026-12-15", { ars_por_usd: 1000 });

    const nueva = await pedir("POST", `${base}/versiones`, { desde: 1, actualizacion: icc });
    expect(nueva.statusCode).toBe(201);
    const v2 = VersionDetalleSchema.parse(nueva.json());
    expect(v2).toMatchObject({
      numero: 2,
      estado: "borrador",
      fecha: HOY,
      tipo_cambio: { fecha: "2026-12-15", ars_por_usd: 1000 },
      origen: { desde: 1, factor: 1.05 },
    });
    expect(v2.totales.total).toBe(231_000);
    expect(v2.totales.equivalente).toEqual({ monto: 231, moneda: "USD" });

    const c = ComparacionSchema.parse((await pedir("GET", `${base}/comparar?a=1&b=2`)).json());
    expect(c.totales).toEqual({ a: 220_000, b: 231_000, diferencia: 11_000, variacion_pct: 5 });
    expect(c.rubros.map((r) => r.variacion_pct)).toEqual([5, 5]);
    expect((await pedir("GET", `${base}/comparar?a=1&b=1`)).statusCode).toBe(422);
    expect((await pedir("GET", `${base}/comparar?a=1&b=9`)).statusCode).toBe(404);

    const pdf = await pedir("GET", `${base}/versiones/2/pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["content-disposition"]).toBe(`attachment; filename="presupuesto-${p.id}-v2.pdf"`);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");

    // Aprobación del cliente: primero se envía.
    const v2Enviada = (
      await pedir("POST", `${base}/versiones/2/estado`, {
        revision: 1,
        estado: "enviado",
        fecha: HOY,
        nota: null,
      })
    ).json();
    const aprobada = await pedir("POST", `${base}/versiones/2/estado`, {
      revision: v2Enviada.revision,
      estado: "aprobado",
      fecha: HOY,
      nota: "Firmado en el estudio",
    });
    expect(aprobada.json()).toMatchObject({
      estado: "aprobado",
      respondida_el: HOY,
      estado_nota: "Firmado en el estudio",
    });

    const lista = ListaPresupuestosSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/presupuestos`)).json(),
    );
    expect(lista[0]!.versiones.map((v) => [v.numero, v.estado])).toEqual([
      [2, "aprobado"],
      [1, "enviado"],
    ]);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    expect(linea.filter((e) => e.tipo === "presupuesto").map((e) => e.titulo)).toEqual(
      expect.arrayContaining([
        "Presupuesto enviado: Obra completa (versión 1)",
        "Presupuesto enviado: Obra completa (versión 2)",
        "Presupuesto aprobado: Obra completa (versión 2)",
      ]),
    );
    await app.close();
  });

  it("valida la entrada sin repetirla y no actualiza dólares por ICC", async () => {
    const { app, pedir, proyectoId } = await preparar();
    const mal = await pedir("POST", `/api/panel/proyectos/${proyectoId}/presupuestos`, {
      titulo: "<script>",
      moneda: "EUR",
      plantilla: "vivienda",
    });
    expect(mal.statusCode).toBe(400);
    expect(mal.body).not.toContain("script");
    expect(mal.body).not.toContain("EUR");

    const p = (
      await pedir("POST", `/api/panel/proyectos/${proyectoId}/presupuestos`, {
        titulo: "En dólares",
        moneda: "USD",
        plantilla: "vacia",
      })
    ).json();
    const r = await pedir("POST", `/api/panel/presupuestos/${p.id}/versiones`, {
      desde: 1,
      actualizacion: { tipo: "indice", serie: "CAC", desde: "2026-10", hasta: "2026-11" },
    });
    expect(r.statusCode).toBe(422);
    // Un presupuesto vacío no se envía.
    const vacio = await pedir("POST", `/api/panel/presupuestos/${p.id}/versiones/1/estado`, {
      revision: 1,
      estado: "enviado",
      fecha: HOY,
      nota: null,
    });
    expect(vacio.statusCode).toBe(422);
    await app.close();
  });
});

describe("índices y tipos de cambio", () => {
  it("se cargan, se corrigen y se borran; no meses futuros; con CSRF y por rol", async () => {
    const { app, pedir, ingresar, sesion } = await preparar();
    expect((await pedir("PUT", "/api/panel/indices/ICC/2026-12", { valor: 110 })).statusCode).toBe(200);
    expect((await pedir("PUT", "/api/panel/indices/ICC/2027-01", { valor: 111 })).statusCode).toBe(422);
    expect((await pedir("PUT", "/api/panel/indices/UVA/2026-10", { valor: 1 })).statusCode).toBe(400);
    // El IPC y el ICL (alquileres) los carga el área comercial, no arquitectura.
    expect((await pedir("PUT", "/api/panel/indices/IPC/2026-10", { valor: 1 })).statusCode).toBe(403);
    expect((await pedir("PUT", "/api/panel/indices/ICC/2026-13", { valor: 1 })).statusCode).toBe(400);
    expect((await pedir("PUT", "/api/panel/indices/ICC/2026-11", { valor: -1 })).statusCode).toBe(400);
    expect((await pedir("PUT", "/api/panel/tipos-de-cambio/2026-12-17", { ars_por_usd: 1 })).statusCode).toBe(
      422,
    );
    const ok = await pedir("PUT", "/api/panel/indices/ICC/2026-12", { valor: 112.5 });
    expect(ok.json().valores).toEqual([{ serie: "ICC", periodo: "2026-12", valor: 112.5 }]);

    // Sin el token CSRF no se borra.
    const sinCsrf = await app.inject({
      method: "DELETE",
      url: "/api/panel/indices/ICC/2026-12",
      headers: { cookie: sesion.cookie },
    });
    expect(sinCsrf.statusCode).toBe(403);
    expect((await pedir("DELETE", "/api/panel/indices/ICC/2026-12")).json().valores).toEqual([]);
    expect((await pedir("DELETE", "/api/panel/indices/ICC/2026-12")).statusCode).toBe(404);

    // Ventas ve los índices (carga el IPC y el ICL de los alquileres) pero no toca los de la construcción.
    const ventas = await ingresar("ventas");
    expect(
      (await app.inject({ url: "/api/panel/indices", headers: { cookie: ventas.cookie } })).statusCode,
    ).toBe(200);
    const icc = await app.inject({
      method: "PUT",
      url: "/api/panel/indices/ICC/2026-11",
      headers: ventas.cabeceras,
      payload: { valor: 1 },
    });
    expect(icc.statusCode).toBe(403);
    const cliente = await ingresar("cliente");
    expect(
      (await app.inject({ url: "/api/panel/indices", headers: { cookie: cliente.cookie } })).statusCode,
    ).toBe(403);
    await app.close();
  });
});

describe("datos de ejemplo", () => {
  it("el presupuesto de ejemplo trae la versión 1 enviada y la 2 actualizada por ICC", async () => {
    const { app, contenedor, repositorios } = await crearAppDePrueba();
    await cargarProyectoEjemplo(contenedor.proyectos, contenedor.contactos.guardar, HOY);
    await cargarPresupuestoEjemplo(repositorios.indices, contenedor.presupuestos, HOY);
    const [p] = await repositorios.presupuestos.listarDeProyecto(1);
    expect(p!.versiones.map((v) => [v.numero, v.estado])).toEqual([
      [1, "enviado"],
      [2, "borrador"],
    ]);
    expect(p!.versiones[1]!.origen).toMatchObject({
      desde: 1,
      factor: Math.round((104.9 / 102.4) * 1e6) / 1e6,
    });
    await app.close();
  });
});
