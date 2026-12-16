import type { Rol } from "@asociados/shared";
import type { Sesion, Usuario } from "../dominio/usuario.ts";

export interface RepositorioUsuarios {
  porEmail(email: string): Promise<Usuario | null>;
  porId(id: number): Promise<Usuario | null>;
  crear(datos: { email: string; nombre: string; rol: Rol; hash: string }): Promise<Usuario>;
}

export interface RepositorioSesiones {
  guardar(sesion: Sesion): Promise<void>;
  obtener(hashToken: string): Promise<Sesion | null>;
  marcarUso(hashToken: string, cuando: Date): Promise<void>;
  borrar(hashToken: string): Promise<void>;
}

export interface Hasher {
  hashear(contrasena: string): Promise<string>;
  verificar(hash: string, contrasena: string): Promise<boolean>;
}

/** Bloqueo temporal por email después de varios intentos fallidos. */
export interface LimitadorIntentos {
  bloqueado(clave: string, ahora: Date): boolean;
  fallo(clave: string, ahora: Date): void;
  exito(clave: string): void;
}
