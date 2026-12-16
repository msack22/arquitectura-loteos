import { z } from "zod";

export const ROLES = ["admin", "arquitectura", "ventas", "cliente"] as const;
export const RolSchema = z.enum(ROLES);
export type Rol = z.infer<typeof RolSchema>;

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: "Administración",
  arquitectura: "Arquitectura",
  ventas: "Ventas",
  cliente: "Cliente",
};

/** Quiénes cargan propiedades, cambian lotes y ven las consultas. */
export const ROLES_COMERCIALES: readonly Rol[] = ["admin", "ventas"];

export const CredencialesSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(200)),
  contrasena: z.string().min(1).max(200),
});
export type Credenciales = z.infer<typeof CredencialesSchema>;

export const UsuarioSesionSchema = z.object({
  id: z.number().int().positive(),
  nombre: z.string().min(1).max(80),
  rol: RolSchema,
});
export type UsuarioSesion = z.infer<typeof UsuarioSesionSchema>;

/** Lo que devuelve GET /api/auth/sesion. El token CSRF va en la cabecera `x-csrf-token` de cada cambio. */
export const SesionSchema = z.object({
  usuario: UsuarioSesionSchema,
  csrf: z.string().min(20).max(100),
});
export type Sesion = z.infer<typeof SesionSchema>;

export const CABECERA_CSRF = "x-csrf-token";
