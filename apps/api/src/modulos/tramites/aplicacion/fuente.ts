import { ETIQUETA_ESTADO_TRAMITE, tramiteCerrado, type EventoLineaDeTiempo } from "@asociados/shared";
import type { FuenteLineaDeTiempo } from "../../proyectos/aplicacion/puertos.ts";
import type { RepositorioTramites } from "./puertos.ts";

/** Cada cambio de estado de un trámite y, si sigue abierto, su vencimiento (marcado si ya pasó). */
export class FuenteTramites implements FuenteLineaDeTiempo {
  constructor(private readonly tramites: RepositorioTramites) {}

  async eventos(
    proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0],
    hoy: string,
  ): Promise<EventoLineaDeTiempo[]> {
    const lista = await this.tramites.listarDeProyecto(proyecto.proyecto.id);
    return lista.flatMap((t) => {
      const evento = (fecha: string, titulo: string, detalle: string | null): EventoLineaDeTiempo => ({
        fecha,
        tipo: "tramite",
        titulo,
        detalle,
        futuro: fecha > hoy,
        atrasado: false,
        hito_id: null,
      });
      const pasos = t.historial.map((p) =>
        evento(
          p.fecha,
          `${t.nombre}: ${ETIQUETA_ESTADO_TRAMITE[p.estado].toLowerCase()}`,
          [t.ente, p.nota].filter(Boolean).join(" · "),
        ),
      );
      if (t.vence_el && !tramiteCerrado(t.estado)) {
        pasos.push({ ...evento(t.vence_el, `Vence: ${t.nombre}`, t.ente), atrasado: t.vence_el < hoy });
      }
      return pasos;
    });
  }
}
