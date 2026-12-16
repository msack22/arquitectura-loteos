import { eventosDeHitos, eventosDelProyecto } from "../dominio/lineaDeTiempo.ts";
import type { FuenteLineaDeTiempo, RepositorioHitos } from "./puertos.ts";

/** Alta, etapas y cobros: salen del mismo proyecto. */
export const fuenteDelProyecto: FuenteLineaDeTiempo = {
  eventos: async (proyecto, hoy) => eventosDelProyecto(proyecto, hoy),
};

/** Hitos cargados a mano (reuniones, entregas, decisiones del cliente). */
export class FuenteHitos implements FuenteLineaDeTiempo {
  constructor(private readonly hitos: RepositorioHitos) {}

  async eventos(proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0], hoy: string) {
    return eventosDeHitos(await this.hitos.listar(proyecto.proyecto.id), hoy);
  }
}
