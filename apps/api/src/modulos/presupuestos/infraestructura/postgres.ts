import { ActualizacionSchema, RubroEntradaSchema, type Moneda } from "@asociados/shared";
import { z } from "zod";
import { enTransaccion, type Pool } from "../../../compartido/postgres.ts";
import type { RepositorioPresupuestos } from "../aplicacion/puertos.ts";
import type { PresupuestoGuardado, RubroGuardado, VersionGuardada } from "../dominio/presupuesto.ts";

// Lo que sale de la base también se valida: un jsonb editado a mano no llega roto a la pantalla.
const RubrosGuardadosSchema = z.array(
  RubroEntradaSchema.extend({
    ref: z.string(),
    items: z.array(RubroEntradaSchema.shape.items.element.extend({ ref: z.string() })),
  }),
);
const OrigenGuardadoSchema = z
  .object({ desde: z.number(), actualizacion: ActualizacionSchema.nullable(), factor: z.number() })
  .nullable();

interface FilaVersion {
  presupuesto_id: number;
  numero: number;
  revision: number;
  estado: VersionGuardada["estado"];
  moneda: Moneda;
  fecha: string;
  tc_fecha: string | null;
  tc_ars_por_usd: number | null;
  gastos_generales_pct: number;
  iva_pct: number;
  notas: string | null;
  rubros: unknown;
  origen: unknown;
  creada_por: string;
  creada_el: Date;
  enviada_el: string | null;
  respondida_el: string | null;
  estado_nota: string | null;
  estado_por: string | null;
}

interface FilaPresupuesto {
  id: number;
  proyecto_id: number;
  titulo: string;
  creado_el: Date;
}

const aVersion = (f: FilaVersion): VersionGuardada => ({
  numero: f.numero,
  revision: f.revision,
  estado: f.estado,
  moneda: f.moneda,
  fecha: f.fecha,
  tipo_cambio: f.tc_fecha === null ? null : { fecha: f.tc_fecha, ars_por_usd: f.tc_ars_por_usd! },
  gastos_generales_pct: f.gastos_generales_pct,
  iva_pct: f.iva_pct,
  notas: f.notas,
  rubros: RubrosGuardadosSchema.parse(f.rubros) as RubroGuardado[],
  origen: OrigenGuardadoSchema.parse(f.origen),
  creada_por: f.creada_por,
  creada_el: f.creada_el.toISOString(),
  enviada_el: f.enviada_el,
  respondida_el: f.respondida_el,
  estado_nota: f.estado_nota,
  estado_por: f.estado_por,
});

/** Valores de las columnas de la versión, en el orden de los parámetros $3..$19. */
const valoresVersion = (v: VersionGuardada) => [
  v.revision,
  v.estado,
  v.moneda,
  v.fecha,
  v.tipo_cambio?.fecha ?? null,
  v.tipo_cambio?.ars_por_usd ?? null,
  v.gastos_generales_pct,
  v.iva_pct,
  v.notas,
  JSON.stringify(v.rubros),
  v.origen && JSON.stringify(v.origen),
  v.creada_por,
  v.creada_el,
  v.enviada_el,
  v.respondida_el,
  v.estado_nota,
  v.estado_por,
];

const INSERT_VERSION = `INSERT INTO presupuesto_versiones (presupuesto_id, numero, revision, estado, moneda, fecha,
    tc_fecha, tc_ars_por_usd, gastos_generales_pct, iva_pct, notas, rubros, origen, creada_por, creada_el,
    enviada_el, respondida_el, estado_nota, estado_por)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`;

export class PresupuestosPostgres implements RepositorioPresupuestos {
  constructor(private readonly pool: Pool) {}

  private async armar(filas: FilaPresupuesto[]): Promise<PresupuestoGuardado[]> {
    if (filas.length === 0) return [];
    const versiones = await this.pool.query<FilaVersion>(
      "SELECT * FROM presupuesto_versiones WHERE presupuesto_id = ANY($1) ORDER BY presupuesto_id, numero",
      [filas.map((f) => f.id)],
    );
    return filas.map((f) => ({
      id: f.id,
      proyecto_id: f.proyecto_id,
      titulo: f.titulo,
      creado_el: f.creado_el.toISOString(),
      versiones: versiones.rows.filter((v) => v.presupuesto_id === f.id).map(aVersion),
    }));
  }

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaPresupuesto>(
      "SELECT id, proyecto_id, titulo, creado_el FROM presupuestos WHERE proyecto_id = $1 ORDER BY id",
      [proyectoId],
    );
    return this.armar(r.rows);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaPresupuesto>(
      "SELECT id, proyecto_id, titulo, creado_el FROM presupuestos WHERE id = $1",
      [id],
    );
    return (await this.armar(r.rows))[0] ?? null;
  }

  async crear(p: Omit<PresupuestoGuardado, "id">) {
    return enTransaccion(this.pool, async (c) => {
      const r = await c.query<{ id: number }>(
        "INSERT INTO presupuestos (proyecto_id, titulo, creado_el) VALUES ($1, $2, $3) RETURNING id",
        [p.proyecto_id, p.titulo, p.creado_el],
      );
      const id = r.rows[0]!.id;
      for (const v of p.versiones) await c.query(INSERT_VERSION, [id, v.numero, ...valoresVersion(v)]);
      return id;
    });
  }

  async agregarVersion(id: number, v: VersionGuardada) {
    try {
      const r = await this.pool.query(`${INSERT_VERSION} ON CONFLICT (presupuesto_id, numero) DO NOTHING`, [
        id,
        v.numero,
        ...valoresVersion(v),
      ]);
      return r.rowCount === 1;
    } catch (error) {
      // 23503: el presupuesto no existe (clave foránea). Igual que en memoria: false.
      if ((error as { code?: string }).code === "23503") return false;
      throw error;
    }
  }

  async guardarVersion(id: number, revisionLeida: number, v: VersionGuardada) {
    const r = await this.pool.query(
      `UPDATE presupuesto_versiones SET revision = $3, estado = $4, moneda = $5, fecha = $6, tc_fecha = $7,
         tc_ars_por_usd = $8, gastos_generales_pct = $9, iva_pct = $10, notas = $11, rubros = $12, origen = $13,
         creada_por = $14, creada_el = $15, enviada_el = $16, respondida_el = $17, estado_nota = $18,
         estado_por = $19
       WHERE presupuesto_id = $1 AND numero = $2 AND revision = $20`,
      [id, v.numero, ...valoresVersion(v), revisionLeida],
    );
    return r.rowCount === 1;
  }
}
