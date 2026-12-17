import {
  CertificadoSchema,
  GastoSchema,
  LineaDeTiempoSchema,
  TableroObraSchema,
  VersionDetalleSchema,
  type Rol,
} from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { cargarObraEjemplo, cargarPresupuestoEjemplo, cargarProyectoEjemplo } from "../src/datosEjemplo.ts";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

const PDF = Buffer.from("%PDF-1.4\n% comprobante de prueba\n");
// PNG real de 1×1 (el PDF del certificado lo incrusta).
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const multipart = (bytes: Buffer, nombre: string) => {
  const limite = "----limite";
  const cuerpo = Buffer.concat([
    Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="archivo"; filename="${nombre}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { cuerpo, tipo: `multipart/form-data; boundary=${limite}` };
};

/** Proyecto con un presupuesto en pesos: costo directo 1000 (mampostería 600, pintura 400), +10 % GG, +10 % IVA. */
async function preparar(aprobar = true) {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar("arquitectura");
  const pedir = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>) =>
    prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
  const contacto = async (tipo: string, nombre: string) =>
    (
      await pedir("POST", "/api/panel/contactos", {
        tipo,
        nombre,
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      })
    ).json().id as number;
  const clienteId = await contacto("cliente", "Cliente de prueba");
  const proveedorId = await contacto("proveedor", "Corralón de prueba");
  const proyecto = (
    await pedir("POST", "/api/panel/proyectos", {
      nombre: "Casa de prueba",
      cliente_id: clienteId,
      ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
      tipo_obra: "vivienda",
      superficie_m2: null,
      estado: "activo",
      honorario_total: null,
      notas: null,
    })
  ).json();
  const p = (
    await pedir("POST", `/api/panel/proyectos/${proyecto.id}/presupuestos`, {
      titulo: "Obra de prueba",
      moneda: "ARS",
      plantilla: "vacia",
    })
  ).json();
  const item = (descripcion: string, precio: number) => ({
    descripcion,
    unidad: "gl",
    cantidad: 1,
    precio_materiales: precio,
    precio_mano_obra: 0,
  });
  const v = VersionDetalleSchema.parse(
    (
      await pedir("PUT", `/api/panel/presupuestos/${p.id}/versiones/1`, {
        revision: 1,
        moneda: "ARS",
        fecha: HOY,
        tipo_cambio: null,
        gastos_generales_pct: 10,
        iva_pct: 10,
        notas: null,
        rubros: [
          { nombre: "Mampostería", items: [item("Muros", 600)] },
          { nombre: "Pintura", items: [item("Interior", 400)] },
        ],
      })
    ).json(),
  );
  const estado = (revision: number, e: string) =>
    pedir("POST", `/api/panel/presupuestos/${p.id}/versiones/1/estado`, {
      revision,
      estado: e,
      fecha: HOY,
      nota: null,
    });
  await estado(2, "enviado");
  if (aprobar) await estado(3, "aprobado");
  const subir = async (bytes: Buffer, nombre: string, cabeceras = sesion.cabeceras) => {
    const { cuerpo, tipo } = multipart(bytes, nombre);
    return prueba.app.inject({
      method: "POST",
      url: "/api/panel/archivos/obra",
      headers: { ...cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
  };
  return {
    ...prueba,
    pedir,
    subir,
    proyectoId: proyecto.id as number,
    presupuestoId: p.id as number,
    proveedorId,
    mam: v.rubros[0]!.ref,
    pin: v.rubros[1]!.ref,
  };
}

const gasto = (cambios: Record<string, unknown> = {}) => ({
  fecha: HOY,
  rubro_ref: null,
  proveedor_id: null,
  descripcion: "Gasto de prueba",
  moneda: "ARS",
  monto: 100,
  comprobante: null,
  ...cambios,
});

describe("obra: permisos y archivos privados", () => {
  it("solo administración y arquitectura; sin sesión, 401", async () => {
    const { app, ingresar, presupuestoId, pedir } = await preparar();
    const url = `/api/panel/presupuestos/${presupuestoId}/obra`;
    expect((await pedir("GET", url)).statusCode).toBe(200);
    for (const rol of ["ventas", "cliente"] as Rol[]) {
      const { cookie } = await ingresar(rol);
      expect((await app.inject({ url, headers: { cookie } })).statusCode).toBe(403);
    }
    expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await pedir("GET", "/api/panel/presupuestos/999/obra")).statusCode).toBe(404);
    expect((await pedir("GET", "/api/panel/certificados/999")).statusCode).toBe(404);
    await app.close();
  });

  it("los comprobantes se suben y se ven solo con sesión de arquitectura, nunca por la ruta pública", async () => {
    const { app, subir, ingresar, pedir, almacenamiento } = await preparar();
    const r = await subir(PDF, "factura.pdf");
    expect(r.statusCode).toBe(201);
    const { archivo, url } = r.json() as { archivo: string; url: string };
    expect(archivo).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(url).toBe(`/api/panel/archivos/obra/${archivo}`);
    // No queda en el almacenamiento de fotos públicas.
    expect(almacenamiento.archivos.size).toBe(0);

    const visto = await pedir("GET", url);
    expect(visto.statusCode).toBe(200);
    expect(visto.headers["content-type"]).toBe("application/pdf");
    expect(visto.headers["cache-control"]).toBe("private, max-age=3600");
    expect(visto.rawPayload.equals(PDF)).toBe(true);

    expect((await app.inject({ url })).statusCode).toBe(401);
    const ventas = await ingresar("ventas");
    expect((await app.inject({ url, headers: { cookie: ventas.cookie } })).statusCode).toBe(403);
    expect((await subir(PDF, "factura.pdf", ventas.cabeceras)).statusCode).toBe(403);
    expect((await app.inject({ url: `/api/archivos/fotos/${archivo}` })).statusCode).toBe(404);

    // Lo que no es foto ni PDF se rechaza por sus bytes, aunque se llame .pdf.
    expect((await subir(Buffer.from("<script>alert(1)</script>"), "factura.pdf")).statusCode).toBe(415);
    expect((await pedir("GET", "/api/panel/archivos/obra/..%2F..%2Fpackage.json")).statusCode).toBe(404);
    await app.close();
  });
});

describe("obra: gastos, certificados y tablero", () => {
  it("sin versión aprobada no hay gastos ni certificados", async () => {
    const { app, pedir, presupuestoId } = await preparar(false);
    const tablero = TableroObraSchema.parse(
      (await pedir("GET", `/api/panel/presupuestos/${presupuestoId}/obra`)).json(),
    );
    expect(tablero.version).toBeNull();
    const r = await pedir("POST", `/api/panel/presupuestos/${presupuestoId}/gastos`, gasto());
    expect(r.statusCode).toBe(422);
    expect(r.json().error).toBe("sin_version_aprobada");
    expect((await pedir("POST", `/api/panel/presupuestos/${presupuestoId}/certificados`)).statusCode).toBe(
      422,
    );
    await app.close();
  });

  it("flujo completo: gastos en dos monedas, anulación, certificados, PDF, cobro y línea de tiempo", async () => {
    const { app, pedir, subir, presupuestoId, proyectoId, proveedorId, mam, pin } = await preparar();
    const base = `/api/panel/presupuestos/${presupuestoId}`;

    // Gasto en pesos, con proveedor y comprobante
    const { archivo } = (await subir(PDF, "factura.pdf")).json() as { archivo: string };
    const g1 = await pedir(
      "POST",
      `${base}/gastos`,
      gasto({ rubro_ref: mam, proveedor_id: proveedorId, monto: 700, comprobante: archivo }),
    );
    expect(g1.statusCode).toBe(201);
    expect(GastoSchema.parse(g1.json())).toMatchObject({
      rubro: "Mampostería",
      proveedor: { id: proveedorId, nombre: "Corralón de prueba" },
      monto_presupuesto: 700,
      cargado_por: "Persona arquitectura",
    });

    // Gasto en dólares: sin tipo de cambio cargado, no; con él, se convierte
    const usd = gasto({ rubro_ref: pin, moneda: "USD", monto: 0.1 });
    const sinTc = await pedir("POST", `${base}/gastos`, usd);
    expect(sinTc.statusCode).toBe(422);
    expect(sinTc.json().error).toBe("falta_tipo_cambio");
    await pedir("PUT", `/api/panel/tipos-de-cambio/${HOY}`, { ars_por_usd: 1000 });
    const g2 = GastoSchema.parse((await pedir("POST", `${base}/gastos`, usd)).json());
    expect(g2).toMatchObject({ tipo_cambio: { fecha: HOY, ars_por_usd: 1000 }, monto_presupuesto: 100 });

    // Validaciones: rubro ajeno, cliente como proveedor, fecha futura, campos de más
    expect((await pedir("POST", `${base}/gastos`, gasto({ rubro_ref: "otro" }))).statusCode).toBe(422);
    const clientes = (await pedir("GET", "/api/panel/contactos")).json() as { id: number; tipo: string }[];
    const cliente = clientes.find((c) => c.tipo === "cliente")!.id;
    expect((await pedir("POST", `${base}/gastos`, gasto({ proveedor_id: cliente }))).statusCode).toBe(422);
    expect((await pedir("POST", `${base}/gastos`, gasto({ fecha: "2026-12-31" }))).statusCode).toBe(422);
    expect((await pedir("POST", `${base}/gastos`, gasto({ extra: 1 }))).statusCode).toBe(400);

    // Anular: queda listado pero no suma
    const g3 = GastoSchema.parse((await pedir("POST", `${base}/gastos`, gasto({ monto: 999 }))).json());
    const anulado = await pedir("POST", `/api/panel/gastos/${g3.id}/anular`, { motivo: "Cargado dos veces" });
    expect(anulado.json().anulado).toMatchObject({
      por: "Persona arquitectura",
      motivo: "Cargado dos veces",
    });
    expect(
      (await pedir("POST", `/api/panel/gastos/${g3.id}/anular`, { motivo: "Otra vez" })).statusCode,
    ).toBe(409);

    let t = TableroObraSchema.parse((await pedir("GET", `${base}/obra`)).json());
    expect(t.version).toMatchObject({ numero: 1, total: 1210 });
    expect(t.rubros.map((r) => [r.nombre, r.presupuestado, r.gastado])).toEqual([
      ["Mampostería", 660, 700],
      ["Pintura", 440, 100],
    ]);
    expect(t.totales).toMatchObject({ presupuestado: 1100, gastado: 800, desvio: -300, certificado: 0 });
    expect(t.gastos).toHaveLength(3);

    // Certificado 1: borrador → avance → emitido → PDF → cobrado
    const creado = await pedir("POST", `${base}/certificados`);
    expect(creado.statusCode).toBe(201);
    let c = CertificadoSchema.parse(creado.json());
    expect(c).toMatchObject({ numero: 1, estado: "borrador", monto: 0, total_obra: 1210 });
    expect((await pedir("POST", `${base}/certificados`)).statusCode).toBe(409);

    const foto = (await subir(PNG, "obra.png")).json().archivo as string;
    const guardar = (revision: number, avances: { rubro_ref: string; acumulado_pct: number }[]) =>
      pedir("PUT", `/api/panel/certificados/${c.id}`, {
        revision,
        fecha: HOY,
        avances,
        fotos: [foto],
        nota: "Muros terminados hasta la mitad.",
      });
    c = CertificadoSchema.parse((await guardar(1, [{ rubro_ref: mam, acumulado_pct: 50 }])).json());
    expect(c).toMatchObject({ revision: 2, monto: 363, acumulado: 363, fotos: [foto] });
    expect((await guardar(1, [])).statusCode).toBe(409);

    const emitir = await pedir("POST", `/api/panel/certificados/${c.id}/estado`, {
      revision: 2,
      estado: "emitido",
      fecha: HOY,
    });
    c = CertificadoSchema.parse(emitir.json());
    expect(c).toMatchObject({ estado: "emitido", emitido_el: HOY });
    expect((await guardar(3, [])).statusCode).toBe(409);

    const pdf = await pedir("GET", `/api/panel/certificados/${c.id}/pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["content-disposition"]).toBe(
      `attachment; filename="certificado-${presupuestoId}-1.pdf"`,
    );
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");

    await pedir("POST", `/api/panel/certificados/${c.id}/estado`, {
      revision: 3,
      estado: "cobrado",
      fecha: HOY,
    });

    // Certificado 2: parte del 50 %; no se puede bajar; se borra
    const c2 = CertificadoSchema.parse((await pedir("POST", `${base}/certificados`)).json());
    expect(c2.rubros[0]).toMatchObject({ anterior_pct: 50, acumulado_pct: 50 });
    const baja = await pedir("PUT", `/api/panel/certificados/${c2.id}`, {
      revision: 1,
      fecha: HOY,
      avances: [{ rubro_ref: mam, acumulado_pct: 40 }],
      fotos: [],
      nota: null,
    });
    expect(baja.statusCode).toBe(422);
    // El primero ya no es el último: no vuelve a borrador.
    const atras = await pedir("POST", `/api/panel/certificados/${c.id}/estado`, {
      revision: 4,
      estado: "emitido",
      fecha: HOY,
    });
    expect(atras.statusCode).toBe(200);
    const aBorrador = await pedir("POST", `/api/panel/certificados/${c.id}/estado`, {
      revision: 5,
      estado: "borrador",
      fecha: HOY,
    });
    expect(aBorrador.statusCode).toBe(422);
    expect((await pedir("DELETE", `/api/panel/certificados/${c.id}`)).statusCode).toBe(409);
    expect((await pedir("DELETE", `/api/panel/certificados/${c2.id}`)).statusCode).toBe(204);

    t = TableroObraSchema.parse((await pedir("GET", `${base}/obra`)).json());
    expect(t.totales).toMatchObject({ certificado: 363, cobrado: 0, a_cobrar: 363, falta_certificar: 847 });
    expect(t.rubros[0]!.avance_pct).toBe(50);
    expect(t.certificados.map((x) => x.numero)).toEqual([1]);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    const titulos = linea.filter((e) => e.tipo === "certificado").map((e) => e.titulo);
    expect(titulos).toEqual(["Certificado de avance n.º 1 emitido"]);
    await app.close();
  });
});

describe("datos de ejemplo", () => {
  it("la obra de ejemplo trae gastos y dos certificados, el primero cobrado", async () => {
    const { app, contenedor, repositorios } = await crearAppDePrueba();
    await cargarProyectoEjemplo(contenedor.proyectos, contenedor.contactos.guardar, HOY);
    await cargarPresupuestoEjemplo(repositorios.indices, contenedor.presupuestos, HOY);
    await cargarObraEjemplo(
      { ...contenedor.presupuestos, ...contenedor.obra, guardarContacto: contenedor.contactos.guardar },
      HOY,
    );
    const t = await contenedor.obra.tablero.ejecutar({ id: 1, nombre: "Prueba", rol: "admin" }, 1);
    expect(t.version?.numero).toBe(1);
    expect(t.gastos).toHaveLength(5);
    expect(t.sin_rubro).toBe(180_000);
    expect(t.certificados.map((c) => [c.numero, c.estado])).toEqual([
      [2, "emitido"],
      [1, "cobrado"],
    ]);
    expect(t.totales.cobrado).toBeGreaterThan(0);
    expect(t.totales.a_cobrar).toBeGreaterThan(0);
    await app.close();
  });
});
