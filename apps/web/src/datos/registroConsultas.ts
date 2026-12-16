import type { NuevaConsulta } from "@asociados/shared";

/**
 * Avisa a la API que alguien tocó "Consultar por WhatsApp" (sin datos de la persona). No espera respuesta:
 * el enlace a WhatsApp se abre igual aunque esto falle; `keepalive` lo deja terminar si la pestaña cambia.
 */
export function registrarConsulta(consulta: NuevaConsulta): void {
  try {
    void fetch("/api/consultas", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(consulta),
    }).catch(() => undefined);
  } catch {
    /* sin red: no se registra */
  }
}
