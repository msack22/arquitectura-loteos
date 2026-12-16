import type { z } from "zod";
import { ErrorDeDominio } from "./errores.ts";

/** Valida una entrada con Zod. El error al cliente no repite lo que mandó. */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const r = esquema.safeParse(datos);
  if (!r.success) {
    const campos = [...new Set(r.error.issues.map((i) => i.path.join(".") || "datos"))].slice(0, 5);
    throw new ErrorDeDominio(`Revisá: ${campos.join(", ")}.`, "datos_invalidos", 400);
  }
  return r.data;
}
