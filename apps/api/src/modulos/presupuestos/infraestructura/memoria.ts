import type { PresupuestoGuardado, VersionGuardada } from "../dominio/presupuesto.ts";
import type { RepositorioPresupuestos } from "../aplicacion/puertos.ts";

const copia = <T>(x: T): T => structuredClone(x);

export class PresupuestosEnMemoria implements RepositorioPresupuestos {
  private readonly filas = new Map<number, PresupuestoGuardado>();
  private ultimo = 0;

  async listarDeProyecto(proyectoId: number) {
    return [...this.filas.values()].filter((p) => p.proyecto_id === proyectoId).map(copia);
  }

  async obtener(id: number) {
    const p = this.filas.get(id);
    return p ? copia(p) : null;
  }

  async crear(p: Omit<PresupuestoGuardado, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(p), id });
    return id;
  }

  async agregarVersion(id: number, v: VersionGuardada) {
    const p = this.filas.get(id);
    if (!p || p.versiones.some((x) => x.numero === v.numero)) return false;
    p.versiones.push(copia(v));
    p.versiones.sort((a, b) => a.numero - b.numero);
    return true;
  }

  async guardarVersion(id: number, revisionLeida: number, v: VersionGuardada) {
    const p = this.filas.get(id);
    const i = p?.versiones.findIndex((x) => x.numero === v.numero && x.revision === revisionLeida) ?? -1;
    if (!p || i < 0) return false;
    p.versiones[i] = copia(v);
    return true;
  }
}
