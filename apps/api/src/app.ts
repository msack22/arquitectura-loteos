import { randomUUID } from "node:crypto";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import type { Config } from "./config.ts";
import { opcionesLogger } from "./compartido/logger.ts";
import { registrarManejoDeErrores } from "./compartido/errores.ts";
import type { Contenedor } from "./contenedor.ts";
import { rutasSalud } from "./modulos/salud/http/rutas.ts";

export async function construirApp(config: Config, contenedor: Contenedor) {
  const app = Fastify({
    logger: opcionesLogger(config.LOG_LEVEL),
    genReqId: () => randomUUID(),
    bodyLimit: 1024 * 1024,
    trustProxy: config.NODE_ENV === "production",
  });

  await app.register(helmet);
  await app.register(rateLimit, { max: 300, timeWindow: "1 minute" });
  registrarManejoDeErrores(app);

  await app.register(rutasSalud(contenedor.consultarSalud));
  return app;
}
