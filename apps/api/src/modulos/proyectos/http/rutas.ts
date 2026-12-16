import { EtapaClaveSchema } from "@asociados/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  AgregarHito,
  AnularCobro,
  BorrarHito,
  CambiarEtapa,
  CrearProyecto,
  EditarProyecto,
  ListarProyectos,
  ObtenerProyecto,
  RegistrarCobro,
  VerLineaDeTiempo,
} from "../aplicacion/casosDeUso.ts";

const Id = z.coerce.number().int().positive().max(2_147_483_647);
const Parametros = z.object({ id: Id, etapa: EtapaClaveSchema.optional(), item: Id.optional() });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const params = (r: FastifyRequest) => validar(Parametros, r.params);

export function rutasProyectos(casos: {
  listar: ListarProyectos;
  obtener: ObtenerProyecto;
  crear: CrearProyecto;
  editar: EditarProyecto;
  cambiarEtapa: CambiarEtapa;
  registrarCobro: RegistrarCobro;
  anularCobro: AnularCobro;
  agregarHito: AgregarHito;
  borrarHito: BorrarHito;
  lineaDeTiempo: VerLineaDeTiempo;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const base = "/api/panel/proyectos";

    app.get(base, conSesion, async (r) => casos.listar.ejecutar(actor(r)));
    app.post(base, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crear.ejecutar(actor(r), r.body)),
    );
    app.get(`${base}/:id`, conSesion, async (r) => casos.obtener.ejecutar(actor(r), params(r).id));
    app.put(`${base}/:id`, conSesion, async (r) => casos.editar.ejecutar(actor(r), params(r).id, r.body));
    app.patch(`${base}/:id/etapas/:etapa`, conSesion, async (r) => {
      const { id, etapa } = params(r);
      return casos.cambiarEtapa.ejecutar(actor(r), id, etapa!, r.body);
    });
    app.post(`${base}/:id/cobros`, conSesion, async (r) =>
      casos.registrarCobro.ejecutar(actor(r), params(r).id, r.body),
    );
    app.delete(`${base}/:id/cobros/:item`, conSesion, async (r) => {
      const { id, item } = params(r);
      return casos.anularCobro.ejecutar(actor(r), id, item!);
    });
    app.post(`${base}/:id/hitos`, conSesion, async (r) =>
      casos.agregarHito.ejecutar(actor(r), params(r).id, r.body),
    );
    app.delete(`${base}/:id/hitos/:item`, conSesion, async (r) => {
      const { id, item } = params(r);
      return casos.borrarHito.ejecutar(actor(r), id, item!);
    });
    app.get(`${base}/:id/linea-de-tiempo`, conSesion, async (r) =>
      casos.lineaDeTiempo.ejecutar(actor(r), params(r).id),
    );
  };
}
