import type { FastifyError, FastifyInstance } from "fastify";

/** Error de una regla de negocio: se muestra a quien usa la app tal como está. */
export class ErrorDeDominio extends Error {
  constructor(
    message: string,
    readonly codigo: string,
    readonly status = 422,
  ) {
    super(message);
    this.name = "ErrorDeDominio";
  }
}

export const noEncontrado = (que = "No existe.") => new ErrorDeDominio(que, "no_encontrado", 404);
export const sinSesion = () => new ErrorDeDominio("Iniciá sesión para seguir.", "sin_sesion", 401);
export const conflicto = (que = "Otra persona cambió esto recién. Recargá y probá de nuevo.") =>
  new ErrorDeDominio(que, "conflicto", 409);
export const prohibido = () =>
  new ErrorDeDominio("Tu usuario no tiene permiso para esto.", "sin_permiso", 403);

/** Respuestas de error uniformes: detalle solo en el log, al cliente un mensaje y el id del pedido. */
export function registrarManejoDeErrores(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | ErrorDeDominio, request, reply) => {
    if (error instanceof ErrorDeDominio) {
      return reply.status(error.status).send({ error: error.codigo, mensaje: error.message });
    }
    if ("validation" in error && error.validation) {
      return reply.status(400).send({ error: "datos_invalidos", mensaje: "Revisá los datos enviados." });
    }
    const status = "statusCode" in error ? error.statusCode : undefined;
    if (status === 429) {
      return reply.status(429).send({ error: "demasiados_pedidos", mensaje: "Probá de nuevo en un rato." });
    }
    if (status === 413) {
      return reply.status(413).send({ error: "muy_grande", mensaje: "El archivo es demasiado grande." });
    }
    if (status === 415) {
      return reply.status(415).send({ error: "formato_no_soportado", mensaje: "Formato no soportado." });
    }
    if (status && status >= 400 && status < 500) {
      return reply.status(status).send({ error: "pedido_invalido", mensaje: "Revisá los datos enviados." });
    }
    request.log.error({ err: error }, "error no controlado");
    return reply.status(500).send({ error: "error_interno", mensaje: "Algo salió mal.", id: request.id });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: "no_encontrado", mensaje: "No existe." }),
  );
}
