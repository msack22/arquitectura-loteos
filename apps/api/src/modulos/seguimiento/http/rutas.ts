import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  AnularAsiento,
  BorrarPendiente,
  BorrarVisita,
  CrearPendiente,
  EmitirAsiento,
  GuardarPendiente,
  GuardarVisita,
  LibroDeObra,
  MarcarPendiente,
  PdfLibroDeObra,
  PendientesDelProyecto,
  RegistrarVisita,
  VerVisita,
  VisitasDelProyecto,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

export function rutasSeguimiento(casos: {
  visitas: VisitasDelProyecto;
  registrarVisita: RegistrarVisita;
  verVisita: VerVisita;
  guardarVisita: GuardarVisita;
  borrarVisita: BorrarVisita;
  libro: LibroDeObra;
  emitirAsiento: EmitirAsiento;
  anularAsiento: AnularAsiento;
  pdfLibro: PdfLibroDeObra;
  pendientes: PendientesDelProyecto;
  crearPendiente: CrearPendiente;
  guardarPendiente: GuardarPendiente;
  marcarPendiente: MarcarPendiente;
  borrarPendiente: BorrarPendiente;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const proyecto = "/api/panel/proyectos/:id";

    app.get(`${proyecto}/visitas`, conSesion, async (r) => casos.visitas.ejecutar(actor(r), id(r)));
    app.post(`${proyecto}/visitas`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.registrarVisita.ejecutar(actor(r), id(r), r.body)),
    );
    app.get("/api/panel/visitas/:id", conSesion, async (r) => casos.verVisita.ejecutar(actor(r), id(r)));
    app.put("/api/panel/visitas/:id", conSesion, async (r) =>
      casos.guardarVisita.ejecutar(actor(r), id(r), r.body),
    );
    app.delete("/api/panel/visitas/:id", conSesion, async (r, reply) => {
      await casos.borrarVisita.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });

    app.get(`${proyecto}/libro-de-obra`, conSesion, async (r) => casos.libro.ejecutar(actor(r), id(r)));
    app.post(`${proyecto}/libro-de-obra`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.emitirAsiento.ejecutar(actor(r), id(r), r.body)),
    );
    app.get(`${proyecto}/libro-de-obra/pdf`, conSesion, async (r, reply) => {
      const { nombre, bytes } = await casos.pdfLibro.ejecutar(actor(r), id(r));
      return reply
        .header("content-type", "application/pdf")
        .header("content-disposition", `attachment; filename="${nombre}"`)
        .send(bytes);
    });
    app.post("/api/panel/asientos/:id/anular", conSesion, async (r) =>
      casos.anularAsiento.ejecutar(actor(r), id(r), r.body),
    );

    app.get(`${proyecto}/pendientes`, conSesion, async (r) => casos.pendientes.ejecutar(actor(r), id(r)));
    app.post(`${proyecto}/pendientes`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crearPendiente.ejecutar(actor(r), id(r), r.body)),
    );
    app.put("/api/panel/pendientes/:id", conSesion, async (r) =>
      casos.guardarPendiente.ejecutar(actor(r), id(r), r.body),
    );
    app.post("/api/panel/pendientes/:id/hecho", conSesion, async (r) =>
      casos.marcarPendiente.ejecutar(actor(r), id(r), r.body),
    );
    app.delete("/api/panel/pendientes/:id", conSesion, async (r, reply) => {
      await casos.borrarPendiente.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });
  };
}
