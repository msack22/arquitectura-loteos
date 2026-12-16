import type { FastifyInstance } from "fastify";
import type { ConsultarSalud } from "../aplicacion/consultarSalud.ts";

export function rutasSalud(consultarSalud: ConsultarSalud) {
  return async (app: FastifyInstance) => {
    app.get("/api/salud", async (_request, reply) => {
      const salud = await consultarSalud.ejecutar();
      return reply.status(salud.estado === "ok" ? 200 : 503).send(salud);
    });
  };
}
