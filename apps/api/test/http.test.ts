import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LoteoGeoJSONSchema, type LoteoGeoJSON } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { HasherArgon2 } from "../src/modulos/auth/infraestructura/hasherArgon2.ts";
import { LimitadorEnMemoria } from "../src/modulos/auth/infraestructura/limitadorEnMemoria.ts";
import { construirApp } from "../src/app.ts";
import { crearContenedor } from "../src/contenedor.ts";
import { AlmacenamientoDePrueba, config, CONTRASENA, crearAppDePrueba } from "./ayudas.ts";

const LOTEO = 1;

describe("sesión del panel", () => {
  it("ingresa con cookie HttpOnly y SameSite=Lax, devuelve el token CSRF y no revela si el email existe", async () => {
    const { app } = await crearAppDePrueba();
    const malEmail = await app.inject({
      method: "POST",
      url: "/api/auth/ingresar",
      payload: { email: "nadie@ejemplo.test", contrasena: CONTRASENA },
    });
    const malClave = await app.inject({
      method: "POST",
      url: "/api/auth/ingresar",
      payload: { email: "ventas@ejemplo.test", contrasena: "otra" },
    });
    expect(malEmail.statusCode).toBe(401);
    expect(malClave.json()).toEqual(malEmail.json());

    const ok = await app.inject({
      method: "POST",
      url: "/api/auth/ingresar",
      payload: { email: " VENTAS@ejemplo.test ", contrasena: CONTRASENA },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().usuario).toEqual({ id: 3, nombre: "Persona ventas", rol: "ventas" });
    const cookie = ok.cookies.find((c) => c.name === "sesion")!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(ok.body).not.toContain(cookie.value);
    await app.close();
  });

  it("GET /api/auth/sesion sin cookie responde 401; salir borra la sesión", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    expect((await app.inject({ url: "/api/auth/sesion" })).statusCode).toBe(401);
    const { cabeceras, cookie } = await ingresar("ventas");
    expect((await app.inject({ url: "/api/auth/sesion", headers: { cookie } })).json().usuario.rol).toBe(
      "ventas",
    );
    expect(
      (await app.inject({ method: "POST", url: "/api/auth/salir", headers: cabeceras })).statusCode,
    ).toBe(204);
    expect((await app.inject({ url: "/api/auth/sesion", headers: { cookie } })).statusCode).toBe(401);
    await app.close();
  });

  it("bloquea el email después de 5 intentos fallidos", () => {
    const limitador = new LimitadorEnMemoria();
    const t = new Date("2026-12-16T15:00:00Z");
    for (let i = 0; i < 5; i++) limitador.fallo("a@ejemplo.test", t);
    expect(limitador.bloqueado("a@ejemplo.test", t)).toBe(true);
    expect(limitador.bloqueado("a@ejemplo.test", new Date("2026-12-16T15:16:00Z"))).toBe(false);
  });

  it("argon2id verifica la contraseña correcta y rechaza otra", async () => {
    const hasher = new HasherArgon2();
    const hash = await hasher.hashear("contraseña-de-prueba");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await hasher.verificar(hash, "contraseña-de-prueba")).toBe(true);
    expect(await hasher.verificar(hash, "otra")).toBe(false);
    expect(await hasher.verificar("no-es-un-hash", "x")).toBe(false);
  });
});

describe("protección de cambios", () => {
  it("exige el token CSRF de la sesión", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cookie } = await ingresar("ventas");
    const sinToken = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/M1-L01`,
      headers: { cookie },
      payload: { precio_usd: 1 },
    });
    expect(sinToken.statusCode).toBe(403);
    expect(sinToken.json().error).toBe("csrf_invalido");
    await app.close();
  });

  it("acepta pedidos del mismo sitio aunque un proxy cambie el Host", async () => {
    const { app } = await crearAppDePrueba();
    const res = await app.inject({
      method: "POST",
      url: "/api/consultas",
      headers: { origin: "http://127.0.0.1:5173", "sec-fetch-site": "same-origin" },
      payload: { origen: "general" },
    });
    expect(res.statusCode).toBe(204);
    const viejo = await app.inject({
      method: "POST",
      url: "/api/consultas",
      headers: { origin: "https://otro-sitio.example" },
      payload: { origen: "general" },
    });
    expect(viejo.statusCode).toBe(403);
    await app.close();
  });

  it("rechaza pedidos que cambian algo desde otro sitio", async () => {
    const { app } = await crearAppDePrueba();
    const res = await app.inject({
      method: "POST",
      url: "/api/consultas",
      headers: { origin: "https://otro-sitio.example", "sec-fetch-site": "cross-site" },
      payload: { origen: "general" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("los permisos se aplican por rol", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const arquitectura = await ingresar("arquitectura");
    const res = await app.inject({ url: `/api/panel/loteos/${LOTEO}`, headers: arquitectura.cabeceras });
    expect(res.statusCode).toBe(403);
    expect((await app.inject({ url: "/api/panel/consultas" })).statusCode).toBe(401);
    await app.close();
  });
});

describe("loteos", () => {
  it("el sitio público recibe el GeoJSON válido, sin vencimientos de reservas", async () => {
    const { app } = await crearAppDePrueba();
    const res = await app.inject({ url: `/api/loteos/${LOTEO}` });
    expect(res.statusCode).toBe(200);
    const loteo = LoteoGeoJSONSchema.parse(res.json());
    expect(loteo.features).toHaveLength(98);
    expect(res.body).not.toContain("reserva_vence_el");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect((await app.inject({ url: "/api/loteos/5" })).statusCode).toBe(404);
    expect((await app.inject({ url: "/api/loteos/abc" })).statusCode).toBe(400);
    await app.close();
  });

  it("un cambio desde el panel se ve en el sitio y queda en el historial", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const panel = await app.inject({ url: `/api/panel/loteos/${LOTEO}`, headers: cabeceras });
    const disponible = panel.json().lotes.find((l: { estado: string }) => l.estado === "disponible");

    const cambio = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/${disponible.id}`,
      headers: cabeceras,
      payload: { estado: "reservado", reserva_vence_el: "2026-12-31", precio_usd: 41000 },
    });
    expect(cambio.statusCode).toBe(200);
    expect(cambio.json()).toMatchObject({
      estado: "reservado",
      reserva_vence_el: "2026-12-31",
      precio_usd: 41000,
    });

    const publico = LoteoGeoJSONSchema.parse((await app.inject({ url: `/api/loteos/${LOTEO}` })).json());
    expect(publico.features.find((f) => f.properties.id === disponible.id)?.properties).toMatchObject({
      estado: "reservado",
      precio_usd: 41000,
    });

    const historial = await app.inject({
      url: `/api/panel/loteos/${LOTEO}/lotes/${disponible.id}/historial`,
      headers: cabeceras,
    });
    expect(
      historial
        .json()
        .map((h: { campo: string }) => h.campo)
        .sort(),
    ).toEqual(["estado", "precio_usd", "reserva_vence_el"]);
    expect(historial.json()[0].usuario).toBe("Persona ventas");
    await app.close();
  });

  it("una regla de negocio rota responde 422 con un mensaje claro", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const res = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/M1-L01`,
      headers: cabeceras,
      payload: { estado: "reservado" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json()).toEqual({
      error: "falta_vencimiento",
      mensaje: "Indicá hasta qué día vale la reserva.",
    });
    const inexistente = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/Z-99`,
      headers: cabeceras,
      payload: { estado: "vendido" },
    });
    expect(inexistente.statusCode).toBe(404);
    const anular = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/M1-L03`,
      headers: cabeceras,
      payload: { estado: "disponible" },
    });
    expect(anular.statusCode).toBe(403);
    const extra = await app.inject({
      method: "PATCH",
      url: `/api/panel/loteos/${LOTEO}/lotes/M1-L01`,
      headers: cabeceras,
      payload: { estado: "vendido", hackeo: true },
    });
    expect(extra.statusCode).toBe(400);
    await app.close();
  });

  it("importa un plano nuevo conservando los estados", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const archivo: LoteoGeoJSON = LoteoGeoJSONSchema.parse(
      JSON.parse(
        readFileSync(join(import.meta.dirname, "..", "datos-ejemplo", "loteos", "1.geojson"), "utf8"),
      ),
    );
    const vendidos = archivo.features.filter((f) => f.properties.estado === "vendido").length;
    const conTodoDisponible = {
      ...archivo,
      features: archivo.features.map((f) => ({
        ...f,
        properties: { ...f.properties, estado: "disponible" },
      })),
    };
    const res = await app.inject({
      method: "PUT",
      url: `/api/panel/loteos/${LOTEO}/plano`,
      headers: cabeceras,
      payload: conTodoDisponible,
    });
    expect(res.json()).toEqual({ nuevos: 0, actualizados: archivo.features.length, borrados: 0 });
    const publico = LoteoGeoJSONSchema.parse((await app.inject({ url: `/api/loteos/${LOTEO}` })).json());
    expect(publico.features.filter((f) => f.properties.estado === "vendido")).toHaveLength(vendidos);

    const noLoteo = await app.inject({
      method: "PUT",
      url: "/api/panel/loteos/5/plano",
      headers: cabeceras,
      payload: archivo,
    });
    expect(noLoteo.statusCode).toBe(404);
    await app.close();
  });
});

describe("propiedades", () => {
  const nueva = {
    titulo: "Casa con patio en Pueblo Belgrano",
    operacion: "venta",
    tipo: "casa",
    estado: "disponible",
    localidad: "Pueblo Belgrano",
    precio: { monto: 95000, moneda: "USD" },
    dormitorios: 3,
    cochera: true,
    servicios: ["agua", "luz"],
    descripcion: "Casa de ejemplo.",
    fotos: [],
    ubicacion: null,
    destacada: false,
  };

  it("el alta desde el panel aparece en el listado público con su slug", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const alta = await app.inject({
      method: "POST",
      url: "/api/panel/propiedades",
      headers: cabeceras,
      payload: nueva,
    });
    expect(alta.statusCode).toBe(201);
    expect(alta.json()).toMatchObject({ id: 13, slug: "casa-con-patio-en-pueblo-belgrano" });
    const lista = (await app.inject({ url: "/api/propiedades" })).json();
    expect(lista.some((p: { id: number }) => p.id === 13)).toBe(true);

    const edicion = await app.inject({
      method: "PUT",
      url: "/api/panel/propiedades/13",
      headers: cabeceras,
      payload: { ...nueva, estado: "vendido" },
    });
    expect(edicion.json().estado).toBe("vendido");
    await app.close();
  });

  it("rechaza fotos con URL peligrosa y roles sin permiso", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const ventas = await ingresar("ventas");
    const mala = await app.inject({
      method: "POST",
      url: "/api/panel/propiedades",
      headers: ventas.cabeceras,
      payload: { ...nueva, fotos: [{ url: "javascript:alert(1)", alt: "x" }] },
    });
    expect(mala.statusCode).toBe(400);
    const cliente = await ingresar("cliente");
    const sinPermiso = await app.inject({
      method: "POST",
      url: "/api/panel/propiedades",
      headers: cliente.cabeceras,
      payload: nueva,
    });
    expect(sinPermiso.statusCode).toBe(403);
    await app.close();
  });
});

describe("consultas", () => {
  it("registra la consulta sin datos personales y el panel la lista", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const res = await app.inject({
      method: "POST",
      url: "/api/consultas",
      payload: { origen: "lote", propiedad_id: 1, lote_id: "M1-L03" },
    });
    expect(res.statusCode).toBe(204);
    const conDatos = await app.inject({
      method: "POST",
      url: "/api/consultas",
      payload: { origen: "general", telefono: "5490000000000" },
    });
    expect(conDatos.statusCode).toBe(400);
    const { cabeceras } = await ingresar("ventas");
    const lista = (await app.inject({ url: "/api/panel/consultas", headers: cabeceras })).json();
    expect(lista).toEqual([
      { id: 1, fecha: "2026-12-16T15:00:00.000Z", origen: "lote", propiedad_id: 1, lote_id: "M1-L03" },
    ]);
    await app.close();
  });
});

describe("fotos", () => {
  const multipart = (bytes: Buffer, nombre = "foto.jpg") => {
    const limite = "----limite";
    const cuerpo = Buffer.concat([
      Buffer.from(
        `--${limite}\r\nContent-Disposition: form-data; name="foto"; filename="${nombre}"\r\nContent-Type: image/jpeg\r\n\r\n`,
      ),
      bytes,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    return { cuerpo, tipo: `multipart/form-data; boundary=${limite}` };
  };
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

  it("guarda una foto real con nombre generado y la sirve; rechaza lo que no es imagen", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const { cuerpo, tipo } = multipart(JPEG);
    const res = await app.inject({
      method: "POST",
      url: "/api/panel/fotos",
      headers: { ...cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
    expect(res.statusCode).toBe(201);
    const url: string = res.json().url;
    expect(url).toMatch(/^\/api\/archivos\/fotos\/[0-9a-f-]{36}\.jpg$/);
    const foto = await app.inject({ url });
    expect(foto.headers["content-type"]).toBe("image/jpeg");
    expect(foto.rawPayload.equals(JPEG)).toBe(true);

    const html = multipart(Buffer.from("<script>alert(1)</script>"), "foto.jpg");
    const mala = await app.inject({
      method: "POST",
      url: "/api/panel/fotos",
      headers: { ...cabeceras, "content-type": html.tipo },
      payload: html.cuerpo,
    });
    expect(mala.statusCode).toBe(415);
    expect((await app.inject({ url: "/api/archivos/fotos/..%2F..%2Fpackage.json" })).statusCode).toBe(404);
    await app.close();
  });
});

describe("video de entrada del loteo", () => {
  const multipart = (bytes: Buffer) => {
    const limite = "----limite";
    const cuerpo = Buffer.concat([
      Buffer.from(
        `--${limite}\r\nContent-Disposition: form-data; name="video"; filename="dron.mp4"\r\nContent-Type: video/mp4\r\n\r\n`,
      ),
      bytes,
      Buffer.from(`\r\n--${limite}--\r\n`),
    ]);
    return { cuerpo, tipo: `multipart/form-data; boundary=${limite}` };
  };
  // Lo mínimo que parece un MP4: tamaño de caja + "ftyp" + marca.
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(40, 7)]);

  it("sin base, el Loteo de ejemplo arranca con su video de muestra (y no lo duplica al reiniciar)", async () => {
    const almacenamiento = new AlmacenamientoDePrueba();
    const opciones = {
      almacenamiento,
      almacenamientoObra: new AlmacenamientoDePrueba(),
      modeloAsistente: null,
    };
    const contenedor = crearContenedor(config, opciones);
    await contenedor.preparar();
    const app = await construirApp(config, contenedor);
    const loteo = await app.inject({ url: "/api/loteos/1" });
    const { modo, video } = loteo.json().loteo.presentacion;
    expect(modo).toBe("video_y_mapa");
    expect(video).toMatch(/^\/api\/archivos\/videos\/[0-9a-f-]{36}\.webm$/);
    const servido = await app.inject({ url: video, headers: { range: "bytes=0-3" } });
    expect(servido.statusCode).toBe(206);
    expect(servido.rawPayload).toEqual(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    expect((await app.inject({ url: "/api/loteos/2" })).json().loteo.presentacion.modo).toBe("mapa");

    const otraVez = crearContenedor(config, { ...opciones, almacenamiento });
    await otraVez.preparar();
    expect([...almacenamiento.archivos.keys()].filter((n) => n.endsWith(".webm"))).toHaveLength(1);
  });

  it("sube un video, lo sirve por partes y lo usa en la presentación del loteo", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const { cuerpo, tipo } = multipart(MP4);
    const subida = await app.inject({
      method: "POST",
      url: "/api/panel/videos",
      headers: { ...cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
    expect(subida.statusCode).toBe(201);
    const url: string = subida.json().url;
    expect(url).toMatch(/^\/api\/archivos\/videos\/[0-9a-f-]{36}\.mp4$/);

    const entero = await app.inject({ url });
    expect(entero.headers["content-type"]).toBe("video/mp4");
    expect(entero.headers["accept-ranges"]).toBe("bytes");
    expect(entero.rawPayload.equals(MP4)).toBe(true);
    const parte = await app.inject({ url, headers: { range: "bytes=4-11" } });
    expect(parte.statusCode).toBe(206);
    expect(parte.headers["content-range"]).toBe(`bytes 4-11/${MP4.length}`);
    expect(parte.rawPayload.toString("latin1")).toBe("ftypisom");
    expect((await app.inject({ url, headers: { range: "bytes=-4" } })).rawPayload.length).toBe(4);
    expect((await app.inject({ url, headers: { range: "bytes=999-" } })).statusCode).toBe(416);

    const guardar = (payload: object, h = cabeceras) =>
      app.inject({ method: "PUT", url: "/api/panel/loteos/1/presentacion", headers: h, payload });
    expect((await guardar({ modo: "video_y_mapa", video: null })).statusCode).toBe(400);
    const otro = "/api/archivos/videos/6f1b0f5e-9a7e-4c43-9a59-2a8b8f0f6c11.mp4";
    expect((await guardar({ modo: "video", video: otro })).statusCode).toBe(422); // no se subió
    expect((await guardar({ modo: "video", video: "https://otro.sitio/v.mp4" })).statusCode).toBe(400);
    const bien = await guardar({ modo: "video_y_mapa", video: url });
    expect(bien.statusCode).toBe(200);
    expect((await app.inject({ url: "/api/loteos/1" })).json().loteo.presentacion).toEqual({
      modo: "video_y_mapa",
      video: url,
    });
    const cliente = await ingresar("cliente");
    expect((await guardar({ modo: "mapa", video: null }, cliente.cabeceras)).statusCode).toBe(403);
    await app.close();
  });

  it("rechaza lo que no es video y nombres inventados", async () => {
    const { app, ingresar } = await crearAppDePrueba();
    const { cabeceras } = await ingresar("ventas");
    const { cuerpo, tipo } = multipart(Buffer.from("<html><script>alert(1)</script></html>"));
    const mala = await app.inject({
      method: "POST",
      url: "/api/panel/videos",
      headers: { ...cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
    expect(mala.statusCode).toBe(415);
    expect((await app.inject({ url: "/api/archivos/videos/..%2F..%2Fpackage.json" })).statusCode).toBe(404);
    const sinSesion = await app.inject({
      method: "POST",
      url: "/api/panel/videos",
      payload: cuerpo,
      headers: { "content-type": tipo },
    });
    expect(sinSesion.statusCode).toBe(401);
    await app.close();
  });
});
