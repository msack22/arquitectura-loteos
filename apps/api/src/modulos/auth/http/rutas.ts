import { CredencialesSchema } from "@asociados/shared";
import type { FastifyInstance } from "fastify";
import { validar } from "../../../compartido/validacion.ts";
import type { CerrarSesion, IniciarSesion } from "../aplicacion/sesiones.ts";
import { borrarCookie, escribirCookie, requiereSesion, type OpcionesCookie } from "./autenticacion.ts";

export function rutasAuth(casos: { iniciar: IniciarSesion; cerrar: CerrarSesion }, cookie: OpcionesCookie) {
  return async (app: FastifyInstance) => {
    app.post(
      "/api/auth/ingresar",
      { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
      async (request, reply) => {
        const { token, sesion } = await casos.iniciar.ejecutar(validar(CredencialesSchema, request.body));
        escribirCookie(reply, cookie, token);
        return sesion;
      },
    );

    app.get("/api/auth/sesion", { preHandler: requiereSesion }, async (request) => request.sesion);

    app.post("/api/auth/salir", { preHandler: requiereSesion }, async (request, reply) => {
      await casos.cerrar.ejecutar(request.cookies[cookie.nombre]);
      borrarCookie(reply, cookie);
      return reply.status(204).send();
    });
  };
}
