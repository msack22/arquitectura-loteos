import { z } from "zod";

const EsquemaConfig = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3101),
  DATABASE_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Config = z.infer<typeof EsquemaConfig>;

/** Valida las variables de entorno. Si algo falla, nombra la variable pero nunca muestra su valor. */
export function cargarConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = EsquemaConfig.safeParse(env);
  if (!r.success) {
    const problemas = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración inválida (${problemas})`);
  }
  return r.data;
}
