import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  BorrarCobroAlquiler,
  BorrarContrato,
  CrearContrato,
  GuardarContrato,
  RegistrarCobroAlquiler,
  RescindirContrato,
  VerAlquileres,
  VerContrato,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

export function rutasAlquileres(casos: {
  ver: VerAlquileres;
  verContrato: VerContrato;
  crear: CrearContrato;
  guardar: GuardarContrato;
  rescindir: RescindirContrato;
  borrar: BorrarContrato;
  registrarCobro: RegistrarCobroAlquiler;
  borrarCobro: BorrarCobroAlquiler;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const base = "/api/panel/alquileres";

    app.get(base, conSesion, async (r) => casos.ver.ejecutar(actor(r)));
    app.post(base, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crear.ejecutar(actor(r), r.body)),
    );
    app.get(`${base}/:id`, conSesion, async (r) => casos.verContrato.ejecutar(actor(r), id(r)));
    app.put(`${base}/:id`, conSesion, async (r) => casos.guardar.ejecutar(actor(r), id(r), r.body));
    app.delete(`${base}/:id`, conSesion, async (r, reply) => {
      await casos.borrar.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });
    app.post(`${base}/:id/rescindir`, conSesion, async (r) =>
      casos.rescindir.ejecutar(actor(r), id(r), r.body),
    );
    app.post(`${base}/:id/cobros`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.registrarCobro.ejecutar(actor(r), id(r), r.body)),
    );
    app.delete("/api/panel/cobros-alquiler/:id", conSesion, async (r) =>
      casos.borrarCobro.ejecutar(actor(r), id(r)),
    );
  };
}
