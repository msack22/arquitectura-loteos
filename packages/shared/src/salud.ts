import { z } from "zod";

export const EstadoComponenteSchema = z.enum(["ok", "error", "sin_configurar"]);
export type EstadoComponente = z.infer<typeof EstadoComponenteSchema>;

export const SaludSchema = z.object({
  estado: z.enum(["ok", "degradado"]),
  base: EstadoComponenteSchema,
});
export type Salud = z.infer<typeof SaludSchema>;
