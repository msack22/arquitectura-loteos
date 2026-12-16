import { describe, expect, it } from "vitest";
import { construirApp } from "../src/app.ts";
import { cargarConfig } from "../src/config.ts";
import { crearContenedor } from "../src/contenedor.ts";
import type { VerificadorBase } from "../src/modulos/salud/aplicacion/puertos.ts";
import { ConsultarSalud } from "../src/modulos/salud/aplicacion/consultarSalud.ts";

const config = cargarConfig({ NODE_ENV: "test", LOG_LEVEL: "silent" });
const verificador = (estado: Awaited<ReturnType<VerificadorBase["verificar"]>>): VerificadorBase => ({
  verificar: async () => estado,
});

describe("ConsultarSalud", () => {
  it("queda degradado si la base falla", async () => {
    expect(await new ConsultarSalud(verificador("error")).ejecutar()).toEqual({
      estado: "degradado",
      base: "error",
    });
  });

  it("está ok sin base configurada", async () => {
    expect((await new ConsultarSalud(verificador("sin_configurar")).ejecutar()).estado).toBe("ok");
  });
});

describe("GET /api/salud", () => {
  it("responde 200 y cabeceras de seguridad", async () => {
    const app = await construirApp(config, crearContenedor(config, { verificadorBase: verificador("ok") }));
    const res = await app.inject({ method: "GET", url: "/api/salud" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ estado: "ok", base: "ok" });
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    await app.close();
  });

  it("responde 503 si la base no responde", async () => {
    const app = await construirApp(
      config,
      crearContenedor(config, { verificadorBase: verificador("error") }),
    );
    const res = await app.inject({ method: "GET", url: "/api/salud" });
    expect(res.statusCode).toBe(503);
    await app.close();
  });

  it("devuelve 404 en JSON para rutas inexistentes", async () => {
    const app = await construirApp(config, crearContenedor(config));
    const res = await app.inject({ method: "GET", url: "/api/nada" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe("no_encontrado");
    await app.close();
  });
});

describe("cargarConfig", () => {
  it("no muestra el valor de una variable inválida", () => {
    expect(() => cargarConfig({ DATABASE_URL: "clave-secreta-no-url" })).toThrow(/DATABASE_URL/);
    try {
      cargarConfig({ DATABASE_URL: "clave-secreta-no-url" });
    } catch (e) {
      expect(String(e)).not.toContain("clave-secreta");
    }
  });
});
