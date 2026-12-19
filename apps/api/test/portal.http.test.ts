import {
  AccesoPortalCreadoSchema,
  AccesoPortalSchema,
  PortalClienteSchema,
  type Rol,
  type UsuarioSesion,
} from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { ocultarTokens } from "../src/compartido/logger.ts";
import { relojFijo } from "../src/compartido/reloj.ts";
import { crearContenedor } from "../src/contenedor.ts";
import { AlmacenamientoDePrueba, config, crearAppDePrueba, HOY } from "./ayudas.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

async function preparar() {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar("arquitectura");
  const pedir = (method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH", url: string, payload?: object) =>
    prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
  const cliente = await pedir("POST", "/api/panel/contactos", {
    tipo: "cliente",
    nombre: "Cliente de prueba",
    telefono: null,
    email: null,
    cuit: null,
    notas: null,
  });
  const proyecto = await pedir("POST", "/api/panel/proyectos", {
    nombre: "Casa de prueba",
    cliente_id: cliente.json().id,
    ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
    tipo_obra: "vivienda",
    superficie_m2: null,
    estado: "activo",
    honorario_total: { monto: 12000, moneda: "USD" },
    notas: "Nota interna: el cliente no la ve.",
  });
  const subirFoto = async () => {
    const limite = "----limite";
    const cuerpo = Buffer.concat([
      Buffer.from(
        `--${limite}\r\nContent-Disposition: form-data; name="archivo"; filename="foto.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      PNG,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    const res = await prueba.app.inject({
      method: "POST",
      url: "/api/panel/archivos/obra",
      headers: { ...sesion.cabeceras, "content-type": `multipart/form-data; boundary=${limite}` },
      payload: cuerpo,
    });
    return res.json().archivo as string;
  };
  return { ...prueba, pedir, subirFoto, proyectoId: proyecto.json().id as number };
}

const visita = (fotos: string[], visible_cliente: boolean, observaciones: string) => ({
  fecha: HOY,
  observaciones,
  ubicacion: null,
  fotos: fotos.map((archivo) => ({ archivo, nota: null })),
  visible_cliente,
});

describe("portal del cliente: el enlace", () => {
  it("solo administración y arquitectura lo generan, ven y revocan", async () => {
    const { app, ingresar, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/portal`;
    expect((await app.inject({ url })).statusCode).toBe(401);
    for (const rol of ["ventas", "cliente"] as Rol[]) {
      const { cabeceras } = await ingresar(rol);
      expect((await app.inject({ url, headers: cabeceras })).statusCode).toBe(403);
      expect((await app.inject({ method: "POST", url, headers: cabeceras })).statusCode).toBe(403);
    }
  });

  it("se genera, se muestra una vez, se regenera (el anterior deja de andar) y se revoca", async () => {
    const { app, pedir, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/portal`;
    expect(AccesoPortalSchema.parse((await pedir("GET", url)).json())).toEqual({
      activo: false,
      creado_el: null,
      creado_por: null,
    });

    const creado = await pedir("POST", url);
    expect(creado.statusCode).toBe(201);
    const primero = AccesoPortalCreadoSchema.parse(creado.json());
    expect(primero).toMatchObject({ activo: true, creado_por: "Persona arquitectura" });
    // Después no se puede volver a leer: el panel solo sabe que está activo.
    expect((await pedir("GET", url)).json()).not.toHaveProperty("token");
    expect((await app.inject({ url: `/api/portal/${primero.token}` })).statusCode).toBe(200);

    const segundo = AccesoPortalCreadoSchema.parse((await pedir("POST", url)).json());
    expect(segundo.token).not.toBe(primero.token);
    expect((await app.inject({ url: `/api/portal/${primero.token}` })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/portal/${segundo.token}` })).statusCode).toBe(200);

    expect((await pedir("DELETE", url)).statusCode).toBe(204);
    const revocado = await app.inject({ url: `/api/portal/${segundo.token}` });
    expect(revocado.statusCode).toBe(404);
    expect(revocado.json().mensaje).toMatch(/no existe o ya no está activo/);
    expect((await pedir("GET", url)).json()).toMatchObject({ activo: false });
  });

  it("un token mal formado o inventado da el mismo 404; un proyecto inexistente, 404", async () => {
    const { app, pedir } = await preparar();
    for (const token of ["corto", "x".repeat(43), "../../etc/passwd"]) {
      const res = await app.inject({ url: `/api/portal/${encodeURIComponent(token)}` });
      expect(res.statusCode).toBe(404);
    }
    expect((await pedir("POST", "/api/panel/proyectos/9999/portal")).statusCode).toBe(404);
  });

  it("los logs no guardan el token", () => {
    expect(ocultarTokens(`/api/portal/${"a".repeat(43)}/fotos/x.jpg`)).toBe(
      "/api/portal/[oculto]/fotos/x.jpg",
    );
    expect(ocultarTokens("/api/panel/proyectos/1/portal")).toBe("/api/panel/proyectos/1/portal");
  });
});

describe("portal del cliente: lo que ve", () => {
  it("avance, pagos y solo las visitas marcadas para el cliente, sin datos internos", async () => {
    const { app, pedir, subirFoto, proyectoId } = await preparar();
    const p = (
      await pedir("PATCH", `/api/panel/proyectos/${proyectoId}/etapas/croquis`, {
        version: 1,
        estado: "en_curso",
        honorario: { tipo: "porcentaje", porcentaje: 10 },
      })
    ).json();
    const cobro = (
      await pedir("POST", `/api/panel/proyectos/${proyectoId}/cobros`, {
        version: p.version,
        etapa: "croquis",
        fecha: HOY,
        monto: 1000,
        moneda: "USD",
        medio: "transferencia",
        nota: "Nota interna del cobro",
      })
    ).statusCode;
    expect(cobro).toBe(200);
    const publica = await subirFoto();
    const privada = await subirFoto();
    await pedir(
      "POST",
      `/api/panel/proyectos/${proyectoId}/visitas`,
      visita([publica], true, "Platea lista."),
    );
    await pedir("POST", `/api/panel/proyectos/${proyectoId}/visitas`, visita([privada], false, "Interna."));

    const { token } = (await pedir("POST", `/api/panel/proyectos/${proyectoId}/portal`)).json();
    const res = await app.inject({ url: `/api/portal/${token}` });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-robots-tag"]).toContain("noindex");
    const portal = PortalClienteSchema.parse(res.json());
    expect(portal.proyecto).toEqual({
      nombre: "Casa de prueba",
      cliente: "Cliente de prueba",
      ubicacion: "Calle Falsa 123, Gualeguaychú",
      tipo_obra: "vivienda",
      estado: "activo",
      etapa_actual: "croquis",
    });
    expect(portal.etapas[0]).toEqual({
      clave: "croquis",
      estado: "en_curso",
      inicio_el: HOY,
      fin_previsto_el: null,
      fin_el: null,
    });
    expect(portal.pagos).toEqual([{ fecha: HOY, etapa: "croquis", monto: 1000, moneda: "USD" }]);
    expect(portal.totales).toEqual({
      honorarios: { USD: 1200 },
      cobrado: { USD: 1000 },
      saldo: { USD: 200 },
    });
    expect(portal.visitas.map((v) => v.observaciones)).toEqual(["Platea lista."]);
    expect(res.body).not.toMatch(/Nota interna|Interna\.|Persona arquitectura|registrado_por|cargada_por/);

    // Fotos: solo las de visitas visibles, con el mismo token.
    const foto = await app.inject({ url: `/api/portal/${token}/fotos/${publica}` });
    expect(foto.statusCode).toBe(200);
    expect(foto.headers["content-type"]).toBe("image/png");
    expect(foto.headers["cache-control"]).toBe("private, max-age=3600");
    expect((await app.inject({ url: `/api/portal/${token}/fotos/${privada}` })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/portal/${"b".repeat(43)}/fotos/${publica}` })).statusCode).toBe(
      404,
    );
  });

  it("los certificados emitidos muestran el avance; los borradores no salen", async () => {
    const contenedor = crearContenedor(config, {
      reloj: relojFijo(`${HOY}T15:00:00Z`),
      almacenamiento: new AlmacenamientoDePrueba(),
      almacenamientoObra: new AlmacenamientoDePrueba(),
    });
    await contenedor.preparar();
    const admin: UsuarioSesion = { id: 1, nombre: "Administración", rol: "admin" };
    const { token } = await contenedor.portal.generar.ejecutar(admin, 1);
    const portal = await contenedor.portal.portal.ejecutar(token);
    expect(portal.certificados.length).toBeGreaterThan(0);
    expect(portal.certificados.every((c) => c.estado === "emitido" || c.estado === "cobrado")).toBe(true);
    const [ultimo, anterior] = portal.certificados;
    expect(ultimo!.avance_pct).toBeGreaterThan(anterior!.avance_pct);
    expect(ultimo!.avance_pct).toBeLessThanOrEqual(100);
    // Del ejemplo: dos visitas para el cliente y una solo para el estudio.
    expect(portal.visitas).toHaveLength(2);
  });
});
