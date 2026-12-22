import { randomUUID } from "node:crypto";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import type { Config } from "./config.ts";
import { registrarManejoDeErrores } from "./compartido/errores.ts";
import { opcionesLogger } from "./compartido/logger.ts";
import { registrarControlDeOrigen } from "./compartido/origen.ts";
import type { Contenedor } from "./contenedor.ts";
import { rutasArchivos } from "./modulos/archivos/http/rutas.ts";
import { opcionesCookie, registrarAutenticacion } from "./modulos/auth/http/autenticacion.ts";
import { rutasAuth } from "./modulos/auth/http/rutas.ts";
import { rutasConsultas } from "./modulos/consultas/http/rutas.ts";
import { rutasContactos } from "./modulos/contactos/http/rutas.ts";
import { rutasObra } from "./modulos/obra/http/rutas.ts";
import { rutasPlanos } from "./modulos/planos/http/rutas.ts";
import { rutasAsistente } from "./modulos/asistente/http/rutas.ts";
import { rutasAlquileres } from "./modulos/alquileres/http/rutas.ts";
import { rutasPortal } from "./modulos/portal/http/rutas.ts";
import { rutasSeguimiento } from "./modulos/seguimiento/http/rutas.ts";
import { rutasTramites } from "./modulos/tramites/http/rutas.ts";
import { rutasLoteos } from "./modulos/loteos/http/rutas.ts";
import { rutasPropiedades } from "./modulos/propiedades/http/rutas.ts";
import { rutasIndices } from "./modulos/indices/http/rutas.ts";
import { rutasPresupuestos } from "./modulos/presupuestos/http/rutas.ts";
import { rutasProyectos } from "./modulos/proyectos/http/rutas.ts";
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
  await app.register(cookie);
  await app.register(multipart);
  registrarManejoDeErrores(app);
  // Los datos de la API cambian desde el panel: el navegador siempre vuelve a preguntar (sin copias viejas).
  app.addHook("onSend", async (request, reply) => {
    // La API no es contenido para buscadores (también evita que se indexe as-api en la copia de revisión).
    reply.header("x-robots-tag", "noindex, nofollow");
    if (request.url.startsWith("/api/") && !reply.hasHeader("cache-control")) {
      reply.header("cache-control", "no-store");
    }
  });
  registrarControlDeOrigen(app, config.ORIGENES_PERMITIDOS);

  const cookieSesion = opcionesCookie(config.NODE_ENV === "production");
  registrarAutenticacion(app, contenedor.auth.validar, cookieSesion);

  await app.register(rutasSalud(contenedor.consultarSalud));
  await app.register(rutasAuth(contenedor.auth, cookieSesion));
  await app.register(rutasPropiedades(contenedor.propiedades));
  await app.register(rutasLoteos(contenedor.loteos));
  await app.register(rutasConsultas(contenedor.consultas));
  await app.register(
    rutasArchivos(
      contenedor.fotos.subir,
      contenedor.fotos.almacenamiento,
      contenedor.archivosObra,
      contenedor.fotos.subirVideo,
    ),
  );
  await app.register(rutasContactos(contenedor.contactos));
  await app.register(rutasProyectos(contenedor.proyectos));
  await app.register(rutasPresupuestos(contenedor.presupuestos));
  await app.register(rutasIndices(contenedor.indices));
  await app.register(rutasObra(contenedor.obra));
  await app.register(rutasTramites(contenedor.tramites));
  await app.register(rutasPlanos(contenedor.planos));
  await app.register(rutasSeguimiento(contenedor.seguimiento));
  await app.register(rutasPortal(contenedor.portal));
  await app.register(rutasAlquileres(contenedor.alquileres));
  await app.register(rutasAsistente(contenedor.asistente));

  app.addHook("onClose", () => contenedor.cerrar());
  return app;
}
