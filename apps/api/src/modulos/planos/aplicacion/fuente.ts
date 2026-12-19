import { ETIQUETA_ESTADO_PLANO, type EventoLineaDeTiempo } from "@asociados/shared";
import { fechaEnArgentina } from "../../../compartido/reloj.ts";
import type { FuenteLineaDeTiempo } from "../../proyectos/aplicacion/puertos.ts";
import type { RepositorioPlanos } from "./puertos.ts";

/** Cada versión subida y cada visado o conforme a obra. */
export class FuentePlanos implements FuenteLineaDeTiempo {
  constructor(private readonly planos: RepositorioPlanos) {}

  async eventos(proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0]): Promise<EventoLineaDeTiempo[]> {
    const lista = await this.planos.listarDeProyecto(proyecto.proyecto.id);
    return lista.flatMap((p) =>
      p.versiones.flatMap((v) => {
        const evento = (fecha: string, titulo: string): EventoLineaDeTiempo => ({
          fecha,
          tipo: "plano",
          titulo,
          detalle: v.nota,
          futuro: false,
          atrasado: false,
          hito_id: null,
        });
        const eventos = [
          evento(fechaEnArgentina(new Date(v.subida_el)), `Plano «${p.nombre}»: versión ${v.numero} subida`),
        ];
        if (v.estado_el) {
          eventos.push(
            evento(
              v.estado_el,
              `Plano «${p.nombre}»: versión ${v.numero} ${ETIQUETA_ESTADO_PLANO[v.estado].toLowerCase()}`,
            ),
          );
        }
        return eventos;
      }),
    );
  }
}
