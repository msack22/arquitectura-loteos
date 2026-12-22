import { randomUUID } from "node:crypto";
import { ROLES_COMERCIALES, type UsuarioSesion } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { detectarFormato, FORMATOS_VIDEO } from "./formatos.ts";
import type { Almacenamiento } from "./subirFoto.ts";

/** Video de entrada de un loteo (dron o Google Earth Studio). 1080p de 30 a 60 s entra holgado. */
export const TAMANO_MAXIMO_VIDEO = 80 * 1024 * 1024;

/** Nombres que genera este sistema: uuid + extensión. Cualquier otro nombre no se sirve. */
export const NOMBRE_VIDEO = /^[0-9a-f-]{36}\.(mp4|webm)$/;

export const tipoDeVideo = (nombre: string) => FORMATOS_VIDEO.find((f) => nombre.endsWith(`.${f.ext}`))?.tipo;

export class SubirVideo {
  constructor(private readonly almacenamiento: Almacenamiento) {}

  /** El tipo se decide por los primeros bytes, no por la extensión ni por lo que diga el navegador. */
  async ejecutar(actor: UsuarioSesion | null, bytes: Buffer): Promise<{ url: string }> {
    exigirRol(actor, ROLES_COMERCIALES);
    if (bytes.length > TAMANO_MAXIMO_VIDEO) {
      throw new ErrorDeDominio(
        "El video pesa más de 80 MB. Exportalo en 1080p o más corto.",
        "muy_grande",
        413,
      );
    }
    const formato = detectarFormato(bytes, FORMATOS_VIDEO);
    if (!formato) throw new ErrorDeDominio("Subí un video MP4 o WebM.", "formato_no_soportado", 415);
    const nombre = `${randomUUID()}.${formato.ext}`;
    await this.almacenamiento.guardar(nombre, bytes);
    return { url: `/api/archivos/videos/${nombre}` };
  }

  /** Para no guardar en un loteo un video que no existe. */
  async existe(nombre: string) {
    return NOMBRE_VIDEO.test(nombre) && (await this.almacenamiento.existe(nombre));
  }
}
