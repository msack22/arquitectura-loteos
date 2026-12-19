import { FotoVisitaSchema, UbicacionVisitaSchema, type TipoAsiento } from "@asociados/shared";
import { z } from "zod";
import type { Pool } from "../../../compartido/postgres.ts";
import type {
  RepositorioLibroObra,
  RepositorioPendientes,
  RepositorioVisitas,
} from "../aplicacion/puertos.ts";
import type {
  AsientoGuardado,
  AsientoSinNumero,
  PendienteGuardado,
  VisitaGuardada,
} from "../dominio/seguimiento.ts";

const copia = <T>(x: T): T => structuredClone(x);
const porFechaDesc = (a: VisitaGuardada, b: VisitaGuardada) => b.fecha.localeCompare(a.fecha) || b.id - a.id;
const porTipoYNumero = (a: AsientoGuardado, b: AsientoGuardado) =>
  a.tipo.localeCompare(b.tipo) || a.numero - b.numero;

/** Lo común de los repositorios en memoria con revisión: listar, obtener, crear, guardar y borrar. */
class TablaEnMemoria<T extends { id: number; proyecto_id: number; revision: number }> {
  protected readonly filas = new Map<number, T>();
  private ultimo = 0;

  async listarDeProyecto(proyectoId: number) {
    return [...this.filas.values()].filter((x) => x.proyecto_id === proyectoId).map(copia);
  }
  async obtener(id: number) {
    const x = this.filas.get(id);
    return x ? copia(x) : null;
  }
  async crear(x: Omit<T, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(x), id } as T);
    return id;
  }
  async guardar(revisionLeida: number, x: T) {
    const actual = this.filas.get(x.id);
    if (!actual || actual.revision !== revisionLeida) return false;
    this.filas.set(x.id, copia(x));
    return true;
  }
  async borrar(id: number, revisionLeida: number) {
    if (this.filas.get(id)?.revision !== revisionLeida) return false;
    return this.filas.delete(id);
  }
}

export class VisitasEnMemoria extends TablaEnMemoria<VisitaGuardada> implements RepositorioVisitas {
  override async listarDeProyecto(proyectoId: number) {
    return (await super.listarDeProyecto(proyectoId)).sort(porFechaDesc);
  }
}

export class PendientesEnMemoria extends TablaEnMemoria<PendienteGuardado> implements RepositorioPendientes {}

export class LibroObraEnMemoria implements RepositorioLibroObra {
  private readonly filas = new Map<number, AsientoGuardado>();
  private ultimo = 0;

  async listarDeProyecto(proyectoId: number) {
    return [...this.filas.values()]
      .filter((a) => a.proyecto_id === proyectoId)
      .sort(porTipoYNumero)
      .map(copia);
  }
  async obtener(id: number) {
    const a = this.filas.get(id);
    return a ? copia(a) : null;
  }
  async crear(a: AsientoSinNumero) {
    const numero =
      Math.max(
        0,
        ...[...this.filas.values()]
          .filter((x) => x.proyecto_id === a.proyecto_id && x.tipo === a.tipo)
          .map((x) => x.numero),
      ) + 1;
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(a), id, numero });
    return { id, numero };
  }
  async anular(a: AsientoGuardado) {
    const actual = this.filas.get(a.id);
    if (!actual || actual.anulacion) return false;
    this.filas.set(a.id, copia(a));
    return true;
  }
}

// --- Postgres --------------------------------------------------------------

// jsonb: se valida al leer.
const Ubicacion = UbicacionVisitaSchema.nullable();
const Fotos = z.array(FotoVisitaSchema);

interface FilaVisita {
  id: number;
  proyecto_id: number;
  revision: number;
  fecha: string;
  observaciones: string;
  ubicacion: unknown;
  fotos: unknown;
  visible_cliente: boolean;
  cargada_por: string;
  cargada_el: Date;
}

const aVisita = (f: FilaVisita): VisitaGuardada => ({
  id: f.id,
  proyecto_id: f.proyecto_id,
  revision: f.revision,
  fecha: f.fecha,
  observaciones: f.observaciones,
  ubicacion: Ubicacion.parse(f.ubicacion),
  fotos: Fotos.parse(f.fotos),
  visible_cliente: f.visible_cliente,
  cargada_por: f.cargada_por,
  cargada_el: f.cargada_el.toISOString(),
});

export class VisitasPostgres implements RepositorioVisitas {
  constructor(private readonly pool: Pool) {}

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaVisita>(
      "SELECT * FROM visitas WHERE proyecto_id = $1 ORDER BY fecha DESC, id DESC",
      [proyectoId],
    );
    return r.rows.map(aVisita);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaVisita>("SELECT * FROM visitas WHERE id = $1", [id]);
    return r.rows[0] ? aVisita(r.rows[0]) : null;
  }

  async crear(v: Omit<VisitaGuardada, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO visitas (proyecto_id, revision, fecha, observaciones, ubicacion, fotos, visible_cliente,
                            cargada_por, cargada_el)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        v.proyecto_id,
        v.revision,
        v.fecha,
        v.observaciones,
        v.ubicacion ? JSON.stringify(v.ubicacion) : null,
        JSON.stringify(v.fotos),
        v.visible_cliente,
        v.cargada_por,
        v.cargada_el,
      ],
    );
    return r.rows[0]!.id;
  }

  async guardar(revisionLeida: number, v: VisitaGuardada) {
    const r = await this.pool.query(
      `UPDATE visitas SET revision = $1, fecha = $2, observaciones = $3, ubicacion = $4, fotos = $5,
                          visible_cliente = $6
       WHERE id = $7 AND revision = $8`,
      [
        v.revision,
        v.fecha,
        v.observaciones,
        v.ubicacion ? JSON.stringify(v.ubicacion) : null,
        JSON.stringify(v.fotos),
        v.visible_cliente,
        v.id,
        revisionLeida,
      ],
    );
    return r.rowCount === 1;
  }

  async borrar(id: number, revisionLeida: number) {
    const r = await this.pool.query("DELETE FROM visitas WHERE id = $1 AND revision = $2", [
      id,
      revisionLeida,
    ]);
    return r.rowCount === 1;
  }
}

interface FilaAsiento {
  id: number;
  proyecto_id: number;
  tipo: TipoAsiento;
  numero: number;
  fecha: string;
  asunto: string;
  texto: string;
  emitido_por: string;
  emitido_el: Date;
  anulado_por: string | null;
  anulado_el: Date | null;
  anulado_motivo: string | null;
}

const aAsiento = (f: FilaAsiento): AsientoGuardado => ({
  id: f.id,
  proyecto_id: f.proyecto_id,
  tipo: f.tipo,
  numero: f.numero,
  fecha: f.fecha,
  asunto: f.asunto,
  texto: f.texto,
  emitido_por: f.emitido_por,
  emitido_el: f.emitido_el.toISOString(),
  anulacion:
    f.anulado_el && f.anulado_por && f.anulado_motivo
      ? { por: f.anulado_por, el: f.anulado_el.toISOString(), motivo: f.anulado_motivo }
      : null,
});

const VIOLACION_UNICA = "23505";

export class LibroObraPostgres implements RepositorioLibroObra {
  constructor(private readonly pool: Pool) {}

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaAsiento>(
      "SELECT * FROM asientos_obra WHERE proyecto_id = $1 ORDER BY tipo, numero",
      [proyectoId],
    );
    return r.rows.map(aAsiento);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaAsiento>("SELECT * FROM asientos_obra WHERE id = $1", [id]);
    return r.rows[0] ? aAsiento(r.rows[0]) : null;
  }

  /**
   * El número es el máximo del tipo en el proyecto más uno. Si dos personas emiten a la vez, la restricción única
   * rechaza a una y se reintenta con el número siguiente.
   */
  async crear(a: AsientoSinNumero) {
    for (let intento = 0; ; intento++) {
      try {
        const r = await this.pool.query<{ id: number; numero: number }>(
          `INSERT INTO asientos_obra (proyecto_id, tipo, numero, fecha, asunto, texto, emitido_por, emitido_el)
           SELECT $1, $2, COALESCE(MAX(numero), 0) + 1, $3, $4, $5, $6, $7
           FROM asientos_obra WHERE proyecto_id = $1 AND tipo = $2
           RETURNING id, numero`,
          [a.proyecto_id, a.tipo, a.fecha, a.asunto, a.texto, a.emitido_por, a.emitido_el],
        );
        return r.rows[0]!;
      } catch (error) {
        if ((error as { code?: string }).code !== VIOLACION_UNICA || intento >= 4) throw error;
      }
    }
  }

  async anular(a: AsientoGuardado) {
    if (!a.anulacion) return false;
    const r = await this.pool.query(
      `UPDATE asientos_obra SET anulado_por = $1, anulado_el = $2, anulado_motivo = $3
       WHERE id = $4 AND anulado_el IS NULL`,
      [a.anulacion.por, a.anulacion.el, a.anulacion.motivo, a.id],
    );
    return r.rowCount === 1;
  }
}

interface FilaPendiente {
  id: number;
  proyecto_id: number;
  revision: number;
  texto: string;
  responsable: string | null;
  vence_el: string | null;
  hecho_el: string | null;
  hecho_por: string | null;
  creado_por: string;
  creado_el: Date;
}

const aPendiente = (f: FilaPendiente): PendienteGuardado => ({
  id: f.id,
  proyecto_id: f.proyecto_id,
  revision: f.revision,
  texto: f.texto,
  responsable: f.responsable,
  vence_el: f.vence_el,
  hecho: f.hecho_el && f.hecho_por ? { el: f.hecho_el, por: f.hecho_por } : null,
  creado_por: f.creado_por,
  creado_el: f.creado_el.toISOString(),
});

export class PendientesPostgres implements RepositorioPendientes {
  constructor(private readonly pool: Pool) {}

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaPendiente>(
      "SELECT * FROM pendientes WHERE proyecto_id = $1 ORDER BY id",
      [proyectoId],
    );
    return r.rows.map(aPendiente);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaPendiente>("SELECT * FROM pendientes WHERE id = $1", [id]);
    return r.rows[0] ? aPendiente(r.rows[0]) : null;
  }

  async crear(p: Omit<PendienteGuardado, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO pendientes (proyecto_id, revision, texto, responsable, vence_el, hecho_el, hecho_por,
                               creado_por, creado_el)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        p.proyecto_id,
        p.revision,
        p.texto,
        p.responsable,
        p.vence_el,
        p.hecho?.el ?? null,
        p.hecho?.por ?? null,
        p.creado_por,
        p.creado_el,
      ],
    );
    return r.rows[0]!.id;
  }

  async guardar(revisionLeida: number, p: PendienteGuardado) {
    const r = await this.pool.query(
      `UPDATE pendientes SET revision = $1, texto = $2, responsable = $3, vence_el = $4, hecho_el = $5,
                             hecho_por = $6
       WHERE id = $7 AND revision = $8`,
      [
        p.revision,
        p.texto,
        p.responsable,
        p.vence_el,
        p.hecho?.el ?? null,
        p.hecho?.por ?? null,
        p.id,
        revisionLeida,
      ],
    );
    return r.rowCount === 1;
  }

  async borrar(id: number, revisionLeida: number) {
    const r = await this.pool.query("DELETE FROM pendientes WHERE id = $1 AND revision = $2", [
      id,
      revisionLeida,
    ]);
    return r.rowCount === 1;
  }
}
