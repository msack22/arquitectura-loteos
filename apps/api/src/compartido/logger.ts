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

/** El token del portal del cliente viaja en la ruta: en los logs queda tapado. */
export const ocultarTokens = (url: string) => url.replace(/^\/api\/portal\/[^/?#]+/, "/api/portal/[oculto]");

export function opcionesLogger(nivel: string): FastifyServerOptions["logger"] {
  return {
    level: nivel,
    redact: { paths: CAMPOS_REDACTADOS, censor: "[oculto]" },
    serializers: {
      req: (r: {
        method: string;
        url: string;
        hostname?: string;
        ip?: string;
        socket?: { remotePort?: number };
      }) => ({
        method: r.method,
        url: ocultarTokens(r.url),
        hostname: r.hostname,
        remoteAddress: r.ip,
        remotePort: r.socket?.remotePort,
      }),
    },
  };
}
