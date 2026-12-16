import type { Rol, UsuarioSesion } from "@asociados/shared";
import { prohibido, sinSesion } from "./errores.ts";

/**
 * Los permisos se verifican en el caso de uso (docs/SEGURIDAD.md), no solo en la ruta o en la pantalla:
 * así ningún camino nuevo hacia el caso de uso se los saltea.
 */
export function exigirRol(actor: UsuarioSesion | null | undefined, roles: readonly Rol[]): UsuarioSesion {
  if (!actor) throw sinSesion();
  if (!roles.includes(actor.rol)) throw prohibido();
  return actor;
}
