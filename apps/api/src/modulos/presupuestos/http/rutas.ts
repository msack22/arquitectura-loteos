import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  CambiarEstadoVersion,
  CompararVersiones,
  CrearPresupuesto,
  CrearVersion,
  EmitirPdf,
  GuardarVersion,
  ListarPresupuestos,
  ObtenerPresupuesto,
  VerVersion,
} from "../aplicacion/casosDeUso.ts";

const Id = z.coerce.number().int().positive().max(2_147_483_647);
const Parametros = z.object({ id: Id, numero: Id.optional() });
const Comparar = z.object({ a: Id, b: Id });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const params = (r: FastifyRequest) => validar(Parametros, r.params);

export function rutasPresupuestos(casos: {
  listar: ListarPresupuestos;
  crear: CrearPresupuesto;
  obtener: ObtenerPresupuesto;
  verVersion: VerVersion;
  guardarVersion: GuardarVersion;
  crearVersion: CrearVersion;
  cambiarEstado: CambiarEstadoVersion;
  comparar: CompararVersiones;
  pdf: EmitirPdf;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const base = "/api/panel/presupuestos";

    app.get("/api/panel/proyectos/:id/presupuestos", conSesion, async (r) =>
      casos.listar.ejecutar(actor(r), params(r).id),
    );
    app.post("/api/panel/proyectos/:id/presupuestos", conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crear.ejecutar(actor(r), params(r).id, r.body)),
    );
    app.get(`${base}/:id`, conSesion, async (r) => casos.obtener.ejecutar(actor(r), params(r).id));
    app.get(`${base}/:id/comparar`, conSesion, async (r) => {
      const { a, b } = validar(Comparar, r.query);
      return casos.comparar.ejecutar(actor(r), params(r).id, a, b);
    });
    app.post(`${base}/:id/versiones`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crearVersion.ejecutar(actor(r), params(r).id, r.body)),
    );
    app.get(`${base}/:id/versiones/:numero`, conSesion, async (r) => {
      const { id, numero } = params(r);
      return casos.verVersion.ejecutar(actor(r), id, numero!);
    });
    app.put(`${base}/:id/versiones/:numero`, conSesion, async (r) => {
      const { id, numero } = params(r);
      return casos.guardarVersion.ejecutar(actor(r), id, numero!, r.body);
    });
    app.post(`${base}/:id/versiones/:numero/estado`, conSesion, async (r) => {
      const { id, numero } = params(r);
      return casos.cambiarEstado.ejecutar(actor(r), id, numero!, r.body);
    });
    app.get(`${base}/:id/versiones/:numero/pdf`, conSesion, async (r, reply) => {
      const { id, numero } = params(r);
      const { nombre, bytes } = await casos.pdf.ejecutar(actor(r), id, numero!);
      return reply
        .header("content-type", "application/pdf")
        .header("content-disposition", `attachment; filename="${nombre}"`)
        .send(bytes);
    });
  };
}
