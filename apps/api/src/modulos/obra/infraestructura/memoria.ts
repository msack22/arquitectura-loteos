import type { RepositorioCertificados, RepositorioGastos } from "../aplicacion/puertos.ts";
import type { CertificadoGuardado } from "../dominio/certificado.ts";
import type { GastoGuardado } from "../dominio/gasto.ts";

const copia = <T>(x: T): T => structuredClone(x);

export class GastosEnMemoria implements RepositorioGastos {
  private readonly filas = new Map<number, GastoGuardado>();
  private ultimo = 0;

  async listar(presupuestoId: number) {
    return [...this.filas.values()].filter((g) => g.presupuesto_id === presupuestoId).map(copia);
  }

  async obtener(id: number) {
    const g = this.filas.get(id);
    return g ? copia(g) : null;
  }

  async agregar(g: Omit<GastoGuardado, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(g), id });
    return id;
  }

  async anular(id: number, anulado: NonNullable<GastoGuardado["anulado"]>) {
    const g = this.filas.get(id);
    if (!g || g.anulado) return false;
    g.anulado = copia(anulado);
    return true;
  }
}

export class CertificadosEnMemoria implements RepositorioCertificados {
  private readonly filas = new Map<number, CertificadoGuardado>();
  private ultimo = 0;

  async listar(presupuestoId: number) {
    return [...this.filas.values()]
      .filter((c) => c.presupuesto_id === presupuestoId)
      .sort((a, b) => a.numero - b.numero)
      .map(copia);
  }

  async obtener(id: number) {
    const c = this.filas.get(id);
    return c ? copia(c) : null;
  }

  async crear(c: Omit<CertificadoGuardado, "id">) {
    const otros = [...this.filas.values()].filter((x) => x.presupuesto_id === c.presupuesto_id);
    if (otros.some((x) => x.numero === c.numero || (c.estado === "borrador" && x.estado === "borrador"))) {
      return null;
    }
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(c), id });
    return id;
  }

  async guardar(revisionLeida: number, c: CertificadoGuardado) {
    const actual = this.filas.get(c.id);
    if (!actual || actual.revision !== revisionLeida) return false;
    this.filas.set(c.id, copia(c));
    return true;
  }

  async borrar(id: number, revisionLeida: number) {
    const actual = this.filas.get(id);
    if (!actual || actual.revision !== revisionLeida) return false;
    return this.filas.delete(id);
  }
}
