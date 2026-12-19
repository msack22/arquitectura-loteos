import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  FotoDelPortal,
  GenerarAccesoPortal,
  RevocarAccesoPortal,
  VerAccesoPortal,
  VerPortal,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const ParametrosPortal = z.object({ token: z.string().max(100), archivo: z.string().max(100).optional() });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

/** El enlace no se puede adivinar (256 bits), pero igual se limita: nadie necesita abrirlo 60 veces por minuto. */
const LIMITE_PORTAL = { rateLimit: { max: 60, timeWindow: "1 minute" } };

export function rutasPortal(casos: {
  ver: VerAccesoPortal;
  generar: GenerarAccesoPortal;
  revocar: RevocarAccesoPortal;
  portal: VerPortal;
  foto: FotoDelPortal;
}) {
  return async (app: FastifyInstance) => {
    // Panel
    app.get("/api/panel/proyectos/:id/portal", { preHandler: requiereSesion }, async (r) =>
      casos.ver.ejecutar(actor(r), id(r)),
    );
    app.post("/api/panel/proyectos/:id/portal", { preHandler: requiereSesion }, async (r, reply) =>
      reply.status(201).send(await casos.generar.ejecutar(actor(r), id(r))),
    );
    app.delete("/api/panel/proyectos/:id/portal", { preHandler: requiereSesion }, async (r, reply) => {
      await casos.revocar.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });

    // Público, con el token del enlace (sin sesión ni cookies).
    app.get("/api/portal/:token", { config: LIMITE_PORTAL }, async (r) =>
      casos.portal.ejecutar(validar(ParametrosPortal, r.params).token),
    );
    app.get("/api/portal/:token/fotos/:archivo", async (r, reply) => {
      const { token, archivo } = validar(ParametrosPortal, r.params);
      const { bytes, tipo } = await casos.foto.ejecutar(token, archivo ?? "");
      // Privada: el navegador del cliente puede guardarla un rato, un proxy o una caché compartida no.
      return reply.type(tipo).header("cache-control", "private, max-age=3600").send(bytes);
    });
  };
}
