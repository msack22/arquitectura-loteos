import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  AnularGasto,
  BorrarCertificado,
  CambiarEstadoCertificado,
  CrearCertificado,
  EmitirPdfCertificado,
  GuardarCertificado,
  RegistrarGasto,
  VerCertificado,
  VerTablero,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });

const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;
const id = (r: FastifyRequest) => validar(Parametros, r.params).id;

export function rutasObra(casos: {
  tablero: VerTablero;
  registrarGasto: RegistrarGasto;
  anularGasto: AnularGasto;
  crearCertificado: CrearCertificado;
  verCertificado: VerCertificado;
  guardarCertificado: GuardarCertificado;
  cambiarEstadoCertificado: CambiarEstadoCertificado;
  borrarCertificado: BorrarCertificado;
  pdfCertificado: EmitirPdfCertificado;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    const presupuesto = "/api/panel/presupuestos/:id";
    const certificado = "/api/panel/certificados/:id";

    app.get(`${presupuesto}/obra`, conSesion, async (r) => casos.tablero.ejecutar(actor(r), id(r)));
    app.post(`${presupuesto}/gastos`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.registrarGasto.ejecutar(actor(r), id(r), r.body)),
    );
    app.post("/api/panel/gastos/:id/anular", conSesion, async (r) =>
      casos.anularGasto.ejecutar(actor(r), id(r), r.body),
    );

    app.post(`${presupuesto}/certificados`, conSesion, async (r, reply) =>
      reply.status(201).send(await casos.crearCertificado.ejecutar(actor(r), id(r))),
    );
    app.get(certificado, conSesion, async (r) => casos.verCertificado.ejecutar(actor(r), id(r)));
    app.put(certificado, conSesion, async (r) => casos.guardarCertificado.ejecutar(actor(r), id(r), r.body));
    app.post(`${certificado}/estado`, conSesion, async (r) =>
      casos.cambiarEstadoCertificado.ejecutar(actor(r), id(r), r.body),
    );
    app.delete(certificado, conSesion, async (r, reply) => {
      await casos.borrarCertificado.ejecutar(actor(r), id(r));
      return reply.status(204).send();
    });
    app.get(`${certificado}/pdf`, conSesion, async (r, reply) => {
      const { nombre, bytes } = await casos.pdfCertificado.ejecutar(actor(r), id(r));
      return reply
        .header("content-type", "application/pdf")
        .header("content-disposition", `attachment; filename="${nombre}"`)
        .send(bytes);
    });
  };
}
