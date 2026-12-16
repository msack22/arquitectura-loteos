import type { FastifyServerOptions } from "fastify";

/** Campos que nunca se escriben en los logs (docs/SEGURIDAD.md). */
export const CAMPOS_REDACTADOS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "*.password",
  "*.contrasena",
  "*.token",
  "*.email",
  "*.telefono",
  "*.dni",
];

export function opcionesLogger(nivel: string): FastifyServerOptions["logger"] {
  return { level: nivel, redact: { paths: CAMPOS_REDACTADOS, censor: "[oculto]" } };
}
