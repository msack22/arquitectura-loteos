import type { FastifyInstance } from "fastify";
import { noEncontrado } from "../../../compartido/errores.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import {
  TAMANO_MAXIMO_ARCHIVO_OBRA,
  TAMANO_MAXIMO_PLANO,
  type LeerArchivoDeObra,
  type SubirArchivoDeObra,
  type SubirPlanoPdf,
} from "../aplicacion/archivosDeObra.ts";
import {
  NOMBRE_FOTO,
  TAMANO_MAXIMO_FOTO,
  tipoDeFoto,
  type Almacenamiento,
  type SubirFoto,
} from "../aplicacion/subirFoto.ts";

export function rutasArchivos(
  subir: SubirFoto,
  almacenamiento: Almacenamiento,
  obra: { subir: SubirArchivoDeObra; subirPlano: SubirPlanoPdf; leer: LeerArchivoDeObra },
) {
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

    // Archivos de obra: privados, con sesión y rol de arquitectura (lo verifica el caso de uso).
    app.post("/api/panel/archivos/obra", { preHandler: requiereSesion }, async (request, reply) => {
      const archivo = await request.file({
        limits: { fileSize: TAMANO_MAXIMO_ARCHIVO_OBRA, files: 1, fields: 0 },
      });
      if (!archivo) throw noEncontrado("No llegó ningún archivo.");
      const bytes = await archivo.toBuffer();
      return reply.status(201).send(await obra.subir.ejecutar(request.sesion?.usuario ?? null, bytes));
    });

    app.post("/api/panel/archivos/planos", { preHandler: requiereSesion }, async (request, reply) => {
      const archivo = await request.file({ limits: { fileSize: TAMANO_MAXIMO_PLANO, files: 1, fields: 0 } });
      if (!archivo) throw noEncontrado("No llegó ningún archivo.");
      const bytes = await archivo.toBuffer();
      return reply.status(201).send(await obra.subirPlano.ejecutar(request.sesion?.usuario ?? null, bytes));
    });

    app.get("/api/panel/archivos/obra/:nombre", { preHandler: requiereSesion }, async (request, reply) => {
      const { nombre } = request.params as { nombre: string };
      const { bytes, tipo } = await obra.leer.ejecutar(request.sesion?.usuario ?? null, nombre);
      return (
        reply
          .type(tipo)
          // Privado: el navegador puede guardarlo, un proxy o una caché compartida no.
          .header("cache-control", "private, max-age=3600")
          // El tipo sale de los primeros bytes al subirlo, y helmet manda nosniff: no se interpreta como HTML.
          .header("content-disposition", `inline; filename="${nombre}"`)
          .send(bytes)
      );
    });
  };
}
