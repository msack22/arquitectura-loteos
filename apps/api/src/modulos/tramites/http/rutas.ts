import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  BorrarTramite,
  CambiarEstadoTramite,
  CargarPlantillasIniciales,
  CrearPlantillaTramite,
  CrearTramite,
  GuardarPlantillaTramite,
  GuardarTramite,
  ListarPlantillasTramite,
  TramitesDelProyecto,
  VerTramite,
  VerVencimientos,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

export function rutasTramites(casos: {
  plantillas: ListarPlantillasTramite;
  crearPlantilla: CrearPlantillaTramite;
  guardarPlantilla: GuardarPlantillaTramite;
  cargarIniciales: CargarPlantillasIniciales;
  delProyecto: TramitesDelProyecto;
  crear: CrearTramite;
  ver: VerTramite;
  guardar: GuardarTramite;
  cambiarEstado: CambiarEstadoTramite;
  borrar: BorrarTramite;
  vencimientos: VerVencimientos;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const plantillas = "/api/panel/plantillas-tramite";
    const tramite = "/api/panel/tramites/:id";

    app.get(plantillas, conSesion, async (r) => casos.plantillas.ejecutar(actor(r)));
    app.post(plantillas, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crearPlantilla.ejecutar(actor(r), r.body)),
    );
    app.put(`${plantillas}/:id`, conSesion, async (r) =>
      casos.guardarPlantilla.ejecutar(actor(r), id(r), r.body),
    );
    app.post(`${plantillas}/iniciales`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.cargarIniciales.ejecutar(actor(r))),
    );

    app.get("/api/panel/proyectos/:id/tramites", conSesion, async (r) =>
      casos.delProyecto.ejecutar(actor(r), id(r)),
    );
    app.post("/api/panel/proyectos/:id/tramites", conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crear.ejecutar(actor(r), id(r), r.body)),
    );
    app.get("/api/panel/vencimientos", conSesion, async (r) => casos.vencimientos.ejecutar(actor(r)));

    app.get(tramite, conSesion, async (r) => casos.ver.ejecutar(actor(r), id(r)));
    app.put(tramite, conSesion, async (r) => casos.guardar.ejecutar(actor(r), id(r), r.body));
    app.post(`${tramite}/estado`, conSesion, async (r) =>
      casos.cambiarEstado.ejecutar(actor(r), id(r), r.body),
    );
    app.delete(tramite, conSesion, async (r, reply) => {
      await casos.borrar.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });
  };
}
