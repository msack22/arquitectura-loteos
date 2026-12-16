import { ETIQUETA_ESTADO_VERSION, textoDinero, type EventoLineaDeTiempo } from "@asociados/shared";
import type { FuenteLineaDeTiempo } from "../../proyectos/aplicacion/puertos.ts";
import { calcular } from "../dominio/presupuesto.ts";
import type { RepositorioPresupuestos } from "./puertos.ts";

/** Envíos y respuestas del cliente a cada versión de presupuesto. */
export class FuentePresupuestos implements FuenteLineaDeTiempo {
  constructor(private readonly repo: RepositorioPresupuestos) {}

  async eventos(proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0]): Promise<EventoLineaDeTiempo[]> {
    const presupuestos = await this.repo.listarDeProyecto(proyecto.proyecto.id);
    const evento = (fecha: string, titulo: string, detalle: string): EventoLineaDeTiempo => ({
      fecha,
      tipo: "presupuesto",
      titulo,
      detalle,
      futuro: false,
      atrasado: false,
      hito_id: null,
    });
    return presupuestos.flatMap((p) =>
      p.versiones.flatMap((v) => {
        const total = textoDinero({ monto: calcular(v).totales.total, moneda: v.moneda });
        const nombre = `${p.titulo} (versión ${v.numero})`;
        const lista: EventoLineaDeTiempo[] = [];
        if (v.enviada_el) lista.push(evento(v.enviada_el, `Presupuesto enviado: ${nombre}`, total));
        if (v.respondida_el) {
          const estado = ETIQUETA_ESTADO_VERSION[v.estado];
          lista.push(
            evento(v.respondida_el, `Presupuesto ${estado.toLowerCase()}: ${nombre}`, v.estado_nota ?? total),
          );
        }
        return lista;
      }),
    );
  }
}
