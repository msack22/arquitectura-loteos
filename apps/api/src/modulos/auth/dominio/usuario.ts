import type { Rol, UsuarioSesion } from "@asociados/shared";

export interface Usuario {
  id: number;
  email: string;
  nombre: string;
  rol: Rol;
  /** Hash argon2id. Nunca sale de la API. */
  hash: string;
  activo: boolean;
}

export interface Sesion {
  /** SHA-256 del token de la cookie: el token mismo no se guarda. */
  hashToken: string;
  usuarioId: number;
  csrf: string;
  creadaEl: Date;
  usadaEl: Date;
}

export const aUsuarioSesion = (u: Usuario): UsuarioSesion => ({ id: u.id, nombre: u.nombre, rol: u.rol });

/** Sin uso durante 8 horas, la sesión vence; aunque se use, dura como mucho 7 días. */
export const INACTIVIDAD_MAXIMA_MS = 8 * 60 * 60 * 1000;
export const DURACION_MAXIMA_MS = 7 * 24 * 60 * 60 * 1000;

export function sesionVigente(s: Sesion, ahora: Date): boolean {
  const t = ahora.getTime();
  return t - s.usadaEl.getTime() < INACTIVIDAD_MAXIMA_MS && t - s.creadaEl.getTime() < DURACION_MAXIMA_MS;
}
