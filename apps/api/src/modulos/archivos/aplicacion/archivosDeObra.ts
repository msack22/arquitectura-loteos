import { randomUUID } from "node:crypto";
import {
  NOMBRE_ARCHIVO_OBRA,
  ROLES_ARQUITECTURA,
  TAMANO_MAXIMO_PLANO_MB,
  urlArchivoObra,
  type UsuarioSesion,
} from "@asociados/shared";
import { ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { detectarFormato, formatoDelNombre, FORMATOS_OBRA, PDF } from "./formatos.ts";
import type { Almacenamiento } from "./subirFoto.ts";

export const TAMANO_MAXIMO_ARCHIVO_OBRA = 10 * 1024 * 1024;

/**
 * Comprobantes de gastos y fotos de respaldo de certificados. Van a un almacenamiento propio, distinto del de
 * fotos de propiedades (que es público): estos solo los sube y los ve el equipo de arquitectura.
 */
export class SubirArchivoDeObra {
  constructor(private readonly almacenamiento: Almacenamiento) {}

  async ejecutar(actor: UsuarioSesion | null, bytes: Buffer): Promise<{ archivo: string; url: string }> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    if (bytes.length > TAMANO_MAXIMO_ARCHIVO_OBRA) {
      throw new ErrorDeDominio("El archivo pesa más de 10 MB.", "muy_grande", 413);
    }
    const formato = detectarFormato(bytes, FORMATOS_OBRA);
    if (!formato) {
      throw new ErrorDeDominio("Subí una foto (JPG, PNG o WebP) o un PDF.", "formato_no_soportado", 415);
    }
    const archivo = `${randomUUID()}.${formato.ext}`;
    await this.almacenamiento.guardar(archivo, bytes);
    return { archivo, url: urlArchivoObra(archivo) };
  }
}

export const TAMANO_MAXIMO_PLANO = TAMANO_MAXIMO_PLANO_MB * 1024 * 1024;

/** Planos: solo PDF, más pesados. Van al mismo almacenamiento privado y se leen por la misma ruta. */
export class SubirPlanoPdf {
  constructor(private readonly almacenamiento: Almacenamiento) {}

  async ejecutar(actor: UsuarioSesion | null, bytes: Buffer): Promise<{ archivo: string; url: string }> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    if (bytes.length > TAMANO_MAXIMO_PLANO) {
      throw new ErrorDeDominio(`El plano pesa más de ${TAMANO_MAXIMO_PLANO_MB} MB.`, "muy_grande", 413);
    }
    if (!PDF.es(bytes)) throw new ErrorDeDominio("Subí el plano en PDF.", "formato_no_soportado", 415);
    const archivo = `${randomUUID()}.pdf`;
    await this.almacenamiento.guardar(archivo, bytes);
    return { archivo, url: urlArchivoObra(archivo) };
  }
}

export class LeerArchivoDeObra {
  constructor(private readonly almacenamiento: Almacenamiento) {}

  async ejecutar(actor: UsuarioSesion | null, archivo: string): Promise<{ bytes: Buffer; tipo: string }> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const bytes = NOMBRE_ARCHIVO_OBRA.test(archivo) ? await this.almacenamiento.leer(archivo) : null;
    if (!bytes) throw noEncontrado();
    return { bytes, tipo: formatoDelNombre(archivo, FORMATOS_OBRA)!.tipo };
  }
}
