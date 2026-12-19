import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  CambiarEstadoVersionPlano,
  CrearPlano,
  EditarPlano,
  PlanosDelProyecto,
  SubirVersionPlano,
  VerPlano,
} from "../aplicacion/casosDeUso.ts";

const Entero = z.coerce.number().int().positive().max(2_147_483_647);
const Parametros = z.object({ id: Entero });
const ParametrosVersion = z.object({ id: Entero, numero: Entero });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

export function rutasPlanos(casos: {
  delProyecto: PlanosDelProyecto;
  crear: CrearPlano;
  ver: VerPlano;
  editar: EditarPlano;
  subirVersion: SubirVersionPlano;
  cambiarEstado: CambiarEstadoVersionPlano;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const plano = "/api/panel/planos/:id";

    app.get("/api/panel/proyectos/:id/planos", conSesion, async (r) =>
      casos.delProyecto.ejecutar(actor(r), id(r)),
    );
    app.post("/api/panel/proyectos/:id/planos", conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crear.ejecutar(actor(r), id(r), r.body)),
    );
    app.get(plano, conSesion, async (r) => casos.ver.ejecutar(actor(r), id(r)));
    app.put(plano, conSesion, async (r) => casos.editar.ejecutar(actor(r), id(r), r.body));
    app.post(`${plano}/versiones`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.subirVersion.ejecutar(actor(r), id(r), r.body)),
    );
    app.post(`${plano}/versiones/:numero/estado`, conSesion, async (r) => {
      const p = validar(ParametrosVersion, r.params);
      return casos.cambiarEstado.ejecutar(actor(r), p.id, p.numero, r.body);
    });
  };
}
