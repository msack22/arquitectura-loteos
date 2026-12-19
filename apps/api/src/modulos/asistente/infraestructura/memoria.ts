import type { Propiedad } from "@asociados/shared";
import type { LectorLoteos } from "../../loteos/aplicacion/puertos.ts";
import type { RepositorioPropiedades } from "../../propiedades/aplicacion/puertos.ts";
import type { LoteoPublicado } from "../dominio/busquedas.ts";
import type {
  Conversacion,
  FuentePublicada,
  RepositorioConversaciones,
  TopeDiario,
} from "../aplicacion/puertos.ts";

/**
 * Conversaciones en memoria: vencen a las 24 horas sin uso y hay un máximo (se descartan las más viejas). No llevan
 * datos personales; si la API se reinicia, la persona empieza una conversación nueva.
 */
export class ConversacionesEnMemoria implements RepositorioConversaciones {
  private readonly filas = new Map<string, { c: Conversacion; vence: number }>();

  constructor(
    private readonly ahora: () => number = Date.now,
    private readonly duracionMs = 24 * 60 * 60 * 1000,
    private readonly maximo = 5000,
  ) {}

  async obtener(id: string) {
    const fila = this.filas.get(id);
    if (!fila || fila.vence < this.ahora()) {
      this.filas.delete(id);
      return null;
    }
    return structuredClone(fila.c);
  }

  async guardar(c: Conversacion) {
    this.filas.delete(c.id);
    this.filas.set(c.id, { c: structuredClone(c), vence: this.ahora() + this.duracionMs });
    // Map conserva el orden de inserción: la primera es la usada hace más tiempo.
    while (this.filas.size > this.maximo) this.filas.delete(this.filas.keys().next().value!);
  }
}

export class TopeDiarioEnMemoria implements TopeDiario {
  private dia = "";
  private usados = 0;

  constructor(private readonly maximo: number) {}

  consumir(dia: string) {
    if (dia !== this.dia) {
      this.dia = dia;
      this.usados = 0;
    }
    if (this.usados >= this.maximo) return false;
    this.usados += 1;
    return true;
  }
}

/** Lo publicado: las propiedades y los loteos (con sus lotes) del sitio. */
export function fuentePublicada(propiedades: RepositorioPropiedades, loteos: LectorLoteos): FuentePublicada {
  return {
    propiedades: () => propiedades.listar(),
    async loteos() {
      const conLoteo = (await propiedades.listar()).filter((p: Propiedad) => p.operacion === "loteo");
      const lista = await Promise.all(
        conLoteo.map(async (propiedad) => ({ propiedad, loteo: await loteos.loteo(propiedad.id) })),
      );
      return lista.filter((x): x is LoteoPublicado => x.loteo !== null);
    },
  };
}
