import { randomUUID } from "node:crypto";
import { ROLES_COMERCIALES, type UsuarioSesion } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { detectarFormato, FORMATOS_FOTO } from "./formatos.ts";

/** Puerto: dónde quedan los archivos (disco en desarrollo; S3/R2 en producción, Sprint 7). */
export interface Almacenamiento {
  guardar(nombre: string, bytes: Buffer): Promise<void>;
  leer(nombre: string): Promise<Buffer | null>;
  existe(nombre: string): Promise<boolean>;
}

export const TAMANO_MAXIMO_FOTO = 8 * 1024 * 1024;

/** Nombres que genera este sistema: uuid + extensión. Cualquier otro nombre no se sirve. */
export const NOMBRE_FOTO = /^[0-9a-f-]{36}\.(jpg|png|webp)$/;

export const tipoDeFoto = (nombre: string) => FORMATOS_FOTO.find((f) => nombre.endsWith(`.${f.ext}`))?.tipo;

export class SubirFoto {
  constructor(private readonly almacenamiento: Almacenamiento) {}

  /** El tipo se decide por los primeros bytes, no por la extensión ni por lo que diga el navegador. */
  async ejecutar(actor: UsuarioSesion | null, bytes: Buffer): Promise<{ url: string }> {
    exigirRol(actor, ROLES_COMERCIALES);
    if (bytes.length > TAMANO_MAXIMO_FOTO) {
      throw new ErrorDeDominio("La foto pesa más de 8 MB.", "muy_grande", 413);
    }
    const formato = detectarFormato(bytes, FORMATOS_FOTO);
    if (!formato) throw new ErrorDeDominio("Subí una foto JPG, PNG o WebP.", "formato_no_soportado", 415);
    const nombre = `${randomUUID()}.${formato.ext}`;
    await this.almacenamiento.guardar(nombre, bytes);
    return { url: `/api/archivos/fotos/${nombre}` };
  }
}
