import { z } from "zod";

const opcional = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const EsquemaConfig = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: z.coerce.number().int().min(1).max(65535).default(3101),
    /** Sin DATABASE_URL la API guarda todo en memoria con los datos de ejemplo (se pierde al reiniciar). */
    DATABASE_URL: opcional.pipe(z.url().optional()),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
    /** Carpeta de las fotos subidas desde el panel (ignorada por git). */
    CARPETA_ARCHIVOS: z.string().default("archivos"),
    /** Orígenes extra desde los que se aceptan cambios, separados por coma (además del propio). */
    ORIGENES_PERMITIDOS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
      ),
    /** Solo en desarrollo sin base: usuario del panel que se crea al arrancar. */
    USUARIO_DESARROLLO_EMAIL: opcional.pipe(z.email().optional()),
    USUARIO_DESARROLLO_CONTRASENA: opcional.pipe(z.string().min(12).optional()),
    /** Asistente de búsqueda (Sprint 10). Sin clave, el chat deriva directo a WhatsApp. La clave nunca va al navegador. */
    NVIDIA_API_KEY: opcional.pipe(
      z
        .string()
        .regex(/^nvapi-[\w-]{20,}$/, "no parece una clave de NVIDIA")
        .optional(),
    ),
    /** API compatible con OpenAI (NVIDIA NIM por defecto). */
    LLM_BASE_URL: z.url().default("https://integrate.api.nvidia.com/v1"),
    /** Modelos en orden de preferencia, separados por coma: si uno falla se prueba el siguiente. */
    LLM_MODELOS: z
      .string()
      .default("")
      .transform((v) =>
        v
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      ),
    /** Mensajes al modelo por día; después el chat ofrece WhatsApp. */
    ASISTENTE_TOPE_DIARIO: z.coerce.number().int().min(0).max(100_000).default(1000),
  })
  .superRefine((c, ctx) => {
    if (c.NVIDIA_API_KEY && c.LLM_MODELOS.length === 0) {
      ctx.addIssue({ code: "custom", path: ["LLM_MODELOS"], message: "falta al menos un modelo" });
    }
    if (c.NODE_ENV !== "production") return;
    if (!c.DATABASE_URL)
      ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "obligatoria en producción" });
    if (c.USUARIO_DESARROLLO_EMAIL || c.USUARIO_DESARROLLO_CONTRASENA) {
      ctx.addIssue({
        code: "custom",
        path: ["USUARIO_DESARROLLO_EMAIL"],
        message: "no se usa en producción",
      });
    }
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
