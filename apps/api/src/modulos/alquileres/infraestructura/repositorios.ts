import { DatosContratoSchema, type CobroAlquiler, type Contrato } from "@asociados/shared";
import { z } from "zod";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioCobrosAlquiler, RepositorioContratos } from "../aplicacion/puertos.ts";

const copia = <T>(x: T): T => structuredClone(x);
const porPeriodo = (a: CobroAlquiler, b: CobroAlquiler) => a.periodo.localeCompare(b.periodo);

export class ContratosEnMemoria implements RepositorioContratos {
  private readonly filas = new Map<number, Contrato>();
  private ultimo = 0;

  async listar() {
    return [...this.filas.values()].sort((a, b) => b.id - a.id).map(copia);
  }
  async obtener(id: number) {
    const c = this.filas.get(id);
    return c ? copia(c) : null;
  }
  async crear(c: Omit<Contrato, "id">) {
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(c), id });
    return id;
  }
  async guardar(revisionLeida: number, c: Contrato) {
    if (this.filas.get(c.id)?.revision !== revisionLeida) return false;
    this.filas.set(c.id, copia(c));
    return true;
  }
  async borrar(id: number, revisionLeida: number) {
    if (this.filas.get(id)?.revision !== revisionLeida) return false;
    return this.filas.delete(id);
  }
}

export class CobrosAlquilerEnMemoria implements RepositorioCobrosAlquiler {
  private readonly filas = new Map<number, CobroAlquiler>();
  private ultimo = 0;

  async delContrato(contratoId: number) {
    return [...this.filas.values()]
      .filter((c) => c.contrato_id === contratoId)
      .sort(porPeriodo)
      .map(copia);
  }
  async todos() {
    return [...this.filas.values()]
      .sort((a, b) => a.contrato_id - b.contrato_id || porPeriodo(a, b))
      .map(copia);
  }
  async obtener(id: number) {
    const c = this.filas.get(id);
    return c ? copia(c) : null;
  }
  async crear(c: Omit<CobroAlquiler, "id">) {
    if ([...this.filas.values()].some((x) => x.contrato_id === c.contrato_id && x.periodo === c.periodo)) {
      return null;
    }
    const id = ++this.ultimo;
    this.filas.set(id, { ...copia(c), id });
    return id;
  }
  async borrar(id: number) {
    return this.filas.delete(id);
  }
}

// --- Postgres --------------------------------------------------------------

// jsonb: se valida al leer (con los mismos defaults y reglas que al cargarlo).
const Datos = DatosContratoSchema;
const Rescision = z.object({ fecha: z.string(), motivo: z.string(), por: z.string() }).nullable();

interface FilaContrato {
  id: number;
  revision: number;
  datos: unknown;
  rescision: unknown;
  creado_por: string;
  creado_el: Date;
}

const aContrato = (f: FilaContrato): Contrato => ({
  id: f.id,
  revision: f.revision,
  datos: Datos.parse(f.datos),
  rescision: Rescision.parse(f.rescision),
  creado_por: f.creado_por,
  creado_el: f.creado_el.toISOString(),
});

interface FilaCobro extends Omit<CobroAlquiler, "registrado_el"> {
  registrado_el: Date;
}
const aCobro = (f: FilaCobro): CobroAlquiler => ({ ...f, registrado_el: f.registrado_el.toISOString() });
const COLUMNAS_COBRO = "id, contrato_id, periodo, fecha, monto, medio, nota, registrado_por, registrado_el";

export class ContratosPostgres implements RepositorioContratos {
  constructor(private readonly pool: Pool) {}

  async listar() {
    const r = await this.pool.query<FilaContrato>("SELECT * FROM contratos_alquiler ORDER BY id DESC");
    return r.rows.map(aContrato);
  }
  async obtener(id: number) {
    const r = await this.pool.query<FilaContrato>("SELECT * FROM contratos_alquiler WHERE id = $1", [id]);
    return r.rows[0] ? aContrato(r.rows[0]) : null;
  }
  async crear(c: Omit<Contrato, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO contratos_alquiler (revision, propiedad_id, datos, rescision, creado_por, creado_el)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [c.revision, c.datos.propiedad_id, c.datos, c.rescision, c.creado_por, c.creado_el],
    );
    return r.rows[0]!.id;
  }
  async guardar(revisionLeida: number, c: Contrato) {
    const r = await this.pool.query(
      `UPDATE contratos_alquiler SET revision = $1, propiedad_id = $2, datos = $3, rescision = $4
       WHERE id = $5 AND revision = $6`,
      [c.revision, c.datos.propiedad_id, c.datos, c.rescision, c.id, revisionLeida],
    );
    return r.rowCount === 1;
  }
  async borrar(id: number, revisionLeida: number) {
    const r = await this.pool.query(
      `DELETE FROM contratos_alquiler c WHERE id = $1 AND revision = $2
       AND NOT EXISTS (SELECT 1 FROM cobros_alquiler WHERE contrato_id = c.id)`,
      [id, revisionLeida],
    );
    return r.rowCount === 1;
  }
}

export class CobrosAlquilerPostgres implements RepositorioCobrosAlquiler {
  constructor(private readonly pool: Pool) {}

  async delContrato(contratoId: number) {
    const r = await this.pool.query<FilaCobro>(
      `SELECT ${COLUMNAS_COBRO} FROM cobros_alquiler WHERE contrato_id = $1 ORDER BY periodo`,
      [contratoId],
    );
    return r.rows.map(aCobro);
  }
  async todos() {
    const r = await this.pool.query<FilaCobro>(
      `SELECT ${COLUMNAS_COBRO} FROM cobros_alquiler ORDER BY contrato_id, periodo`,
    );
    return r.rows.map(aCobro);
  }
  async obtener(id: number) {
    const r = await this.pool.query<FilaCobro>(
      `SELECT ${COLUMNAS_COBRO} FROM cobros_alquiler WHERE id = $1`,
      [id],
    );
    return r.rows[0] ? aCobro(r.rows[0]) : null;
  }
  async crear(c: Omit<CobroAlquiler, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO cobros_alquiler (contrato_id, periodo, fecha, monto, medio, nota, registrado_por, registrado_el)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (contrato_id, periodo) DO NOTHING RETURNING id`,
      [c.contrato_id, c.periodo, c.fecha, c.monto, c.medio, c.nota, c.registrado_por, c.registrado_el],
    );
    return r.rows[0]?.id ?? null;
  }
  async borrar(id: number) {
    const r = await this.pool.query("DELETE FROM cobros_alquiler WHERE id = $1", [id]);
    return r.rowCount === 1;
  }
}
