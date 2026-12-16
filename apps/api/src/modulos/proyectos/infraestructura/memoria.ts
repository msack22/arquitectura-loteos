import type { Cobro, Etapa, Hito, ProyectoEntrada } from "@asociados/shared";
import type { Agregado } from "../dominio/proyecto.ts";
import type { EditorProyectos, RepositorioHitos } from "../aplicacion/puertos.ts";

type CobroGuardado = Cobro & { anulado: boolean };
type Fila = Omit<Agregado, "cobros"> & { cobros: CobroGuardado[] };

/** Copia profunda: quien lee no puede cambiar lo guardado sin pasar por el repositorio. */
const copia = <T>(x: T): T => structuredClone(x);

export class ProyectosEnMemoria implements EditorProyectos {
  private readonly filas = new Map<number, Fila>();
  private ultimo = 0;
  private ultimoCobro = 0;

  private vigente(f: Fila): Agregado {
    const { cobros, ...resto } = copia(f);
    return {
      ...resto,
      cobros: cobros.filter((c) => !c.anulado).map(({ anulado, ...c }) => (void anulado, c)),
    };
  }

  /** La fila si existe y su versión coincide (y en ese caso la sube). */
  private conVersion(id: number, version: number): Fila | null {
    const f = this.filas.get(id);
    if (!f || f.proyecto.version !== version) return null;
    f.proyecto.version += 1;
    return f;
  }

  async listar() {
    return [...this.filas.values()].map((f) => copia({ proyecto: f.proyecto, etapas: f.etapas }));
  }

  async obtener(id: number) {
    const f = this.filas.get(id);
    return f ? this.vigente(f) : null;
  }

  async crear(datos: ProyectoEntrada, etapas: Etapa[], creadoEl: string) {
    const id = ++this.ultimo;
    this.filas.set(id, {
      proyecto: { ...copia(datos), id, version: 1, creado_el: creadoEl },
      etapas: copia(etapas),
      cobros: [],
    });
    return id;
  }

  async actualizar(id: number, version: number, datos: ProyectoEntrada) {
    const f = this.conVersion(id, version);
    if (!f) return false;
    f.proyecto = { ...f.proyecto, ...copia(datos) };
    return true;
  }

  async guardarEtapa(id: number, version: number, etapa: Etapa) {
    const f = this.conVersion(id, version);
    if (!f) return false;
    f.etapas = f.etapas.map((e) => (e.clave === etapa.clave ? copia(etapa) : e));
    return true;
  }

  async agregarCobro(id: number, version: number, cobro: Omit<Cobro, "id">) {
    const f = this.conVersion(id, version);
    if (!f) return false;
    f.cobros.push({ ...copia(cobro), id: ++this.ultimoCobro, anulado: false });
    return true;
  }

  async anularCobro(id: number, cobroId: number) {
    const c = this.filas.get(id)?.cobros.find((x) => x.id === cobroId && !x.anulado);
    if (!c) return false;
    c.anulado = true;
    return true;
  }
}

export class HitosEnMemoria implements RepositorioHitos {
  private readonly lista: (Hito & { proyectoId: number })[] = [];
  private ultimo = 0;

  async listar(proyectoId: number) {
    return this.lista
      .filter((h) => h.proyectoId === proyectoId)
      .map(({ proyectoId, ...h }) => (void proyectoId, { ...h }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
  }

  async agregar(proyectoId: number, hito: Omit<Hito, "id">) {
    const h = { ...hito, id: ++this.ultimo };
    this.lista.push({ ...h, proyectoId });
    return { ...h };
  }

  async borrar(proyectoId: number, hitoId: number) {
    const i = this.lista.findIndex((h) => h.proyectoId === proyectoId && h.id === hitoId);
    if (i < 0) return false;
    this.lista.splice(i, 1);
    return true;
  }
}
