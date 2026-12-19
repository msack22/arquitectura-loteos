import { tramiteCerrado, type PlantillaTramite, type PlantillaTramiteEntrada } from "@asociados/shared";
import type { RepositorioPlantillasTramite, RepositorioTramites } from "../aplicacion/puertos.ts";
import { ordenPlantillas, type TramiteGuardado } from "../dominio/tramite.ts";

const copia = <T>(x: T): T => structuredClone(x);

export class PlantillasTramiteEnMemoria implements RepositorioPlantillasTramite {
  private readonly filas = new Map<number, PlantillaTramite>();
  private ultimo = 0;

  async listar() {
    return [...this.filas.values()].sort(ordenPlantillas).map(copia);
  }

  async obtener(id: number) {
    const p = this.filas.get(id);
    return p ? copia(p) : null;
  }

  async crear(p: PlantillaTramiteEntrada) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(p), id, revision: 1 });
    return id;
  }

  async guardar(id: number, revisionLeida: number, p: PlantillaTramiteEntrada) {
    const actual = this.filas.get(id);
    if (!actual || actual.revision !== revisionLeida) return false;
    this.filas.set(id, { ...copia(p), id, revision: revisionLeida + 1 });
    return true;
  }
}

export class TramitesEnMemoria implements RepositorioTramites {
  private readonly filas = new Map<number, TramiteGuardado>();
  private ultimo = 0;

  async listarDeProyecto(proyectoId: number) {
    return [...this.filas.values()].filter((t) => t.proyecto_id === proyectoId).map(copia);
  }

  async listarPorVencer(hasta: string) {
    return [...this.filas.values()]
      .filter((t) => t.vence_el !== null && t.vence_el <= hasta && !tramiteCerrado(t.estado))
      .map(copia);
  }

  async obtener(id: number) {
    const t = this.filas.get(id);
    return t ? copia(t) : null;
  }

  async crear(t: Omit<TramiteGuardado, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(t), id });
    return id;
  }

  async guardar(revisionLeida: number, t: TramiteGuardado) {
    const actual = this.filas.get(t.id);
    if (!actual || actual.revision !== revisionLeida) return false;
    this.filas.set(t.id, copia(t));
    return true;
  }

  async borrar(id: number, revisionLeida: number) {
    const actual = this.filas.get(id);
    if (!actual || actual.revision !== revisionLeida) return false;
    return this.filas.delete(id);
  }
}
