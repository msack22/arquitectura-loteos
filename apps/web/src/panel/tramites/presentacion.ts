import type { TramiteResumen } from "@asociados/shared";
import { fechaCorta } from "../proyectos/presentacion";

/** Texto del aviso de vencimiento (o null si no hay que avisar). */
export function textoAviso(t: Pick<TramiteResumen, "aviso" | "vence_el">) {
  if (t.aviso === "vencido") return `Venció el ${fechaCorta(t.vence_el)}`;
  if (t.aviso === "por_vencer") return `Vence el ${fechaCorta(t.vence_el)}`;
  return null;
}
