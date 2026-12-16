import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type { GuardarContacto, ListarContactos } from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

export function rutasContactos(casos: { listar: ListarContactos; guardar: GuardarContacto }) {
  return async (app: FastifyInstance) => {
    app.get("/api/panel/contactos", { preHandler: requiereSesion }, async (request) =>
      casos.listar.ejecutar(request.sesion?.usuario ?? null),
    );

    app.post("/api/panel/contactos", { preHandler: requiereSesion }, async (request, reply) => {
      const contacto = await casos.guardar.ejecutar(request.sesion?.usuario ?? null, null, request.body);
      return reply.status(201).send(contacto);
    });

    app.put("/api/panel/contactos/:id", { preHandler: requiereSesion }, async (request) =>
      casos.guardar.ejecutar(
        request.sesion?.usuario ?? null,
        validar(Parametros, request.params).id,
        request.body,
      ),
    );
  };
}
