import type { FastifyInstance } from "fastify";
import { noEncontrado } from "../../../compartido/errores.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import {
  NOMBRE_FOTO,
  TAMANO_MAXIMO_FOTO,
  tipoDeFoto,
  type Almacenamiento,
  type SubirFoto,
} from "../aplicacion/subirFoto.ts";

export function rutasArchivos(subir: SubirFoto, almacenamiento: Almacenamiento) {
  return async (app: FastifyInstance) => {
    app.post("/api/panel/fotos", { preHandler: requiereSesion }, async (request, reply) => {
      const archivo = await request.file({ limits: { fileSize: TAMANO_MAXIMO_FOTO, files: 1, fields: 0 } });
      if (!archivo) throw noEncontrado("No llegó ninguna foto.");
      const bytes = await archivo.toBuffer();
      return reply.status(201).send(await subir.ejecutar(request.sesion?.usuario ?? null, bytes));
    });

    app.get("/api/archivos/fotos/:nombre", async (request, reply) => {
      const { nombre } = request.params as { nombre: string };
      const bytes = NOMBRE_FOTO.test(nombre) ? await almacenamiento.leer(nombre) : null;
      if (!bytes) throw noEncontrado();
      return reply
        .type(tipoDeFoto(nombre)!)
        .header("cache-control", "public, max-age=31536000, immutable")
        .send(bytes);
    });
  };
}
