import { timingSafeEqual } from "node:crypto";
import { CABECERA_CSRF, type Sesion } from "@asociados/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ErrorDeDominio, sinSesion } from "../../../compartido/errores.ts";
import type { ValidarSesion } from "../aplicacion/sesiones.ts";
import { DURACION_MAXIMA_MS } from "../dominio/usuario.ts";

declare module "fastify" {
  interface FastifyRequest {
    /** Sesión del panel, si la cookie es válida. */
    sesion: Sesion | null;
  }
}

export interface OpcionesCookie {
  nombre: string;
  segura: boolean;
}

/** En producción el prefijo `__Host-` obliga a HTTPS, sin dominio y con path "/". */
export const opcionesCookie = (produccion: boolean): OpcionesCookie => ({
  nombre: produccion ? "__Host-sesion" : "sesion",
  segura: produccion,
});

export function escribirCookie(reply: FastifyReply, o: OpcionesCookie, token: string) {
  reply.setCookie(o.nombre, token, {
    httpOnly: true,
    secure: o.segura,
    sameSite: "lax",
    path: "/",
    maxAge: DURACION_MAXIMA_MS / 1000,
  });
}

export function borrarCookie(reply: FastifyReply, o: OpcionesCookie) {
  reply.clearCookie(o.nombre, { httpOnly: true, secure: o.segura, sameSite: "lax", path: "/" });
}

/** Lee la cookie de cada pedido a la API y deja la sesión en `request.sesion`. */
export function registrarAutenticacion(app: FastifyInstance, validar: ValidarSesion, o: OpcionesCookie) {
  app.decorateRequest("sesion", null);
  app.addHook("onRequest", async (request) => {
    if (!request.url.startsWith("/api/")) return;
    request.sesion = await validar.ejecutar(request.cookies[o.nombre]);
  });
}

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * preHandler de las rutas del panel: exige sesión y, si el pedido cambia algo, el token CSRF de la sesión
 * en la cabecera. Otro sitio no puede leer ese token, así que no puede armar el pedido.
 */
export async function requiereSesion(request: FastifyRequest) {
  if (!request.sesion) throw sinSesion();
  if (request.method === "GET" || request.method === "HEAD") return;
  const enviado = request.headers[CABECERA_CSRF];
  if (typeof enviado !== "string" || !iguales(enviado, request.sesion.csrf)) {
    throw new ErrorDeDominio("La sesión expiró. Recargá la página.", "csrf_invalido", 403);
  }
}
