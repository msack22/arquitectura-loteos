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

/** Respuestas de error uniformes: detalle solo en el log, al cliente un mensaje y el id del pedido. */
export function registrarManejoDeErrores(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | ErrorDeDominio, request, reply) => {
    if (error instanceof ErrorDeDominio) {
      return reply.status(error.status).send({ error: error.codigo, mensaje: error.message });
    }
    if ("validation" in error && error.validation) {
      return reply.status(400).send({ error: "datos_invalidos", mensaje: "Revisá los datos enviados." });
    }
    if ("statusCode" in error && error.statusCode === 429) {
      return reply.status(429).send({ error: "demasiados_pedidos", mensaje: "Probá de nuevo en un rato." });
    }
    request.log.error({ err: error }, "error no controlado");
    return reply.status(500).send({ error: "error_interno", mensaje: "Algo salió mal.", id: request.id });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: "no_encontrado", mensaje: "No existe." }),
  );
}
