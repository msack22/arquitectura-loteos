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
import { NOMBRE_VIDEO, TAMANO_MAXIMO_VIDEO, tipoDeVideo, type SubirVideo } from "../aplicacion/subirVideo.ts";

export function rutasArchivos(
  subir: SubirFoto,
  almacenamiento: Almacenamiento,
  obra: { subir: SubirArchivoDeObra; subirPlano: SubirPlanoPdf; leer: LeerArchivoDeObra },
  subirVideo: SubirVideo,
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

    app.post("/api/panel/videos", { preHandler: requiereSesion }, async (request, reply) => {
      const archivo = await request.file({ limits: { fileSize: TAMANO_MAXIMO_VIDEO, files: 1, fields: 0 } });
      if (!archivo) throw noEncontrado("No llegó ningún video.");
      const bytes = await archivo.toBuffer();
      return reply.status(201).send(await subirVideo.ejecutar(request.sesion?.usuario ?? null, bytes));
    });

    // Videos públicos (entrada de los loteos). Con pedidos por partes (Range): Safari no reproduce un video sin eso,
    // y el navegador puede empezar a mostrarlo antes de bajarlo entero.
    app.get("/api/archivos/videos/:nombre", async (request, reply) => {
      const { nombre } = request.params as { nombre: string };
      const bytes = NOMBRE_VIDEO.test(nombre) ? await almacenamiento.leer(nombre) : null;
      if (!bytes) throw noEncontrado();
      reply
        .type(tipoDeVideo(nombre)!)
        .header("accept-ranges", "bytes")
        .header("cache-control", "public, max-age=31536000, immutable");
      const rango = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range ?? "");
      if (!rango || (rango[1] === "" && rango[2] === "")) return reply.send(bytes);
      const total = bytes.length;
      let desde = rango[1] === "" ? total - Number(rango[2]) : Number(rango[1]);
      let hasta = rango[1] === "" || rango[2] === "" ? total - 1 : Number(rango[2]);
      desde = Math.max(0, desde);
      hasta = Math.min(hasta, total - 1);
      if (desde > hasta || desde >= total) {
        return reply.status(416).header("content-range", `bytes */${total}`).send();
      }
      return reply
        .status(206)
        .header("content-range", `bytes ${desde}-${hasta}/${total}`)
        .send(bytes.subarray(desde, hasta + 1));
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
