import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type { GuardarPropiedad, ListarPropiedades, ObtenerPropiedad } from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

export function rutasPropiedades(casos: {
  listar: ListarPropiedades;
  obtener: ObtenerPropiedad;
  guardar: GuardarPropiedad;
}) {
  return async (app: FastifyInstance) => {
    app.get("/api/propiedades", async () => casos.listar.ejecutar());

    app.get("/api/propiedades/:id", async (request) =>
      casos.obtener.ejecutar(validar(Parametros, request.params).id),
    );

    app.post("/api/panel/propiedades", { preHandler: requiereSesion }, async (request, reply) => {
      const creada = await casos.guardar.ejecutar(request.sesion?.usuario ?? null, null, request.body);
      return reply.status(201).send(creada);
    });

    app.put("/api/panel/propiedades/:id", { preHandler: requiereSesion }, async (request) => {
      const { id } = validar(Parametros, request.params);
      return casos.guardar.ejecutar(request.sesion?.usuario ?? null, id, request.body);
    });
  };
}
