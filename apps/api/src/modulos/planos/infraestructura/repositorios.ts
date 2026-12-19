import { VersionPlanoSchema, type CategoriaPlano } from "@asociados/shared";
import { z } from "zod";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioPlanos } from "../aplicacion/puertos.ts";
import type { PlanoGuardado } from "../dominio/plano.ts";

const copia = <T>(x: T): T => structuredClone(x);

export class PlanosEnMemoria implements RepositorioPlanos {
  private readonly filas = new Map<number, PlanoGuardado>();
  private ultimo = 0;

  async listarDeProyecto(proyectoId: number) {
    return [...this.filas.values()].filter((p) => p.proyecto_id === proyectoId).map(copia);
  }

  async obtener(id: number) {
    const p = this.filas.get(id);
    return p ? copia(p) : null;
  }

  async crear(p: Omit<PlanoGuardado, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(p), id });
    return id;
  }

  async guardar(revisionLeida: number, p: PlanoGuardado) {
    const actual = this.filas.get(p.id);
    if (!actual || actual.revision !== revisionLeida) return false;
    this.filas.set(p.id, copia(p));
    return true;
  }
}

// jsonb: se valida al leer.
const Versiones = z.array(VersionPlanoSchema).min(1);

interface FilaPlano {
  id: number;
  proyecto_id: number;
  revision: number;
  nombre: string;
  categoria: CategoriaPlano;
  versiones: unknown;
  creado_por: string;
  creado_el: Date;
}

const aPlano = (f: FilaPlano): PlanoGuardado => ({
  id: f.id,
  proyecto_id: f.proyecto_id,
  revision: f.revision,
  nombre: f.nombre,
  categoria: f.categoria,
  versiones: Versiones.parse(f.versiones),
  creado_por: f.creado_por,
  creado_el: f.creado_el.toISOString(),
});

export class PlanosPostgres implements RepositorioPlanos {
  constructor(private readonly pool: Pool) {}

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaPlano>("SELECT * FROM planos WHERE proyecto_id = $1 ORDER BY id", [
      proyectoId,
    ]);
    return r.rows.map(aPlano);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaPlano>("SELECT * FROM planos WHERE id = $1", [id]);
    return r.rows[0] ? aPlano(r.rows[0]) : null;
  }

  async crear(p: Omit<PlanoGuardado, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO planos (proyecto_id, revision, nombre, categoria, versiones, creado_por, creado_el)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [
        p.proyecto_id,
        p.revision,
        p.nombre,
        p.categoria,
        JSON.stringify(p.versiones),
        p.creado_por,
        p.creado_el,
      ],
    );
    return r.rows[0]!.id;
  }

  async guardar(revisionLeida: number, p: PlanoGuardado) {
    const r = await this.pool.query(
      `UPDATE planos SET revision = $1, nombre = $2, categoria = $3, versiones = $4
       WHERE id = $5 AND revision = $6`,
      [p.revision, p.nombre, p.categoria, JSON.stringify(p.versiones), p.id, revisionLeida],
    );
    return r.rowCount === 1;
  }
}
