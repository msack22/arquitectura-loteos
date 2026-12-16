import type { FastifyInstance } from "fastify";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type { ListarConsultas, RegistrarConsulta } from "../aplicacion/casosDeUso.ts";

export function rutasConsultas(casos: { registrar: RegistrarConsulta; listar: ListarConsultas }) {
  return async (app: FastifyInstance) => {
    // Público (el sitio lo llama antes de abrir WhatsApp): sin sesión, con límite por IP.
    app.post(
      "/api/consultas",
      { config: { rateLimit: { max: 20, timeWindow: "1 minute" } }, bodyLimit: 2048 },
      async (request, reply) => {
        await casos.registrar.ejecutar(request.body);
        return reply.status(204).send();
      },
    );

    app.get("/api/panel/consultas", { preHandler: requiereSesion }, async (request) =>
      casos.listar.ejecutar(request.sesion?.usuario ?? null),
    );
  };
}
