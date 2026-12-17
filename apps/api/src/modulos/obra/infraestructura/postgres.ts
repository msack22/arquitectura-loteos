import { ArchivoObraSchema, type Moneda } from "@asociados/shared";
import { z } from "zod";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioCertificados, RepositorioGastos } from "../aplicacion/puertos.ts";
import type { CertificadoGuardado } from "../dominio/certificado.ts";
import type { GastoGuardado } from "../dominio/gasto.ts";

interface FilaGasto {
  id: number;
  presupuesto_id: number;
  fecha: string;
  rubro_ref: string | null;
  rubro_nombre: string | null;
  proveedor_id: number | null;
  descripcion: string;
  moneda: Moneda;
  monto: number;
  tc_fecha: string | null;
  tc_ars_por_usd: number | null;
  comprobante: string | null;
  cargado_por: string;
  cargado_el: Date;
  anulado_por: string | null;
  anulado_el: Date | null;
  anulado_motivo: string | null;
}

const aGasto = (f: FilaGasto): GastoGuardado => ({
  id: f.id,
  presupuesto_id: f.presupuesto_id,
  fecha: f.fecha,
  rubro_ref: f.rubro_ref,
  rubro_nombre: f.rubro_nombre,
  proveedor_id: f.proveedor_id,
  descripcion: f.descripcion,
  moneda: f.moneda,
  monto: f.monto,
  tipo_cambio: f.tc_fecha === null ? null : { fecha: f.tc_fecha, ars_por_usd: f.tc_ars_por_usd! },
  comprobante: f.comprobante,
  cargado_por: f.cargado_por,
  cargado_el: f.cargado_el.toISOString(),
  anulado:
    f.anulado_el === null
      ? null
      : { por: f.anulado_por!, el: f.anulado_el.toISOString(), motivo: f.anulado_motivo! },
});

export class GastosPostgres implements RepositorioGastos {
  constructor(private readonly pool: Pool) {}

  async listar(presupuestoId: number) {
    const r = await this.pool.query<FilaGasto>("SELECT * FROM gastos WHERE presupuesto_id = $1 ORDER BY id", [
      presupuestoId,
    ]);
    return r.rows.map(aGasto);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaGasto>("SELECT * FROM gastos WHERE id = $1", [id]);
    return r.rows[0] ? aGasto(r.rows[0]) : null;
  }

  async agregar(g: Omit<GastoGuardado, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO gastos (presupuesto_id, fecha, rubro_ref, rubro_nombre, proveedor_id, descripcion, moneda, monto,
         tc_fecha, tc_ars_por_usd, comprobante, cargado_por, cargado_el, anulado_por, anulado_el, anulado_motivo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) RETURNING id`,
      [
        g.presupuesto_id,
        g.fecha,
        g.rubro_ref,
        g.rubro_nombre,
        g.proveedor_id,
        g.descripcion,
        g.moneda,
        g.monto,
        g.tipo_cambio?.fecha ?? null,
        g.tipo_cambio?.ars_por_usd ?? null,
        g.comprobante,
        g.cargado_por,
        g.cargado_el,
        g.anulado?.por ?? null,
        g.anulado?.el ?? null,
        g.anulado?.motivo ?? null,
      ],
    );
    return r.rows[0]!.id;
  }

  async anular(id: number, a: NonNullable<GastoGuardado["anulado"]>) {
    const r = await this.pool.query(
      `UPDATE gastos SET anulado_por = $2, anulado_el = $3, anulado_motivo = $4
       WHERE id = $1 AND anulado_el IS NULL`,
      [id, a.por, a.el, a.motivo],
    );
    return r.rowCount === 1;
  }
}

// Lo que sale de la base también se valida: un jsonb editado a mano no llega roto a la pantalla.
const AvancesSchema = z.array(z.object({ rubro_ref: z.string(), acumulado_pct: z.number().min(0).max(100) }));
const FotosSchema = z.array(ArchivoObraSchema);

interface FilaCertificado {
  id: number;
  presupuesto_id: number;
  numero: number;
  version_numero: number;
  revision: number;
  estado: CertificadoGuardado["estado"];
  fecha: string;
  avances: unknown;
  fotos: unknown;
  nota: string | null;
  creado_por: string;
  creado_el: Date;
  emitido_el: string | null;
  cobrado_el: string | null;
  estado_por: string | null;
}

const aCertificado = (f: FilaCertificado): CertificadoGuardado => ({
  id: f.id,
  presupuesto_id: f.presupuesto_id,
  numero: f.numero,
  version_numero: f.version_numero,
  revision: f.revision,
  estado: f.estado,
  fecha: f.fecha,
  avances: AvancesSchema.parse(f.avances),
  fotos: FotosSchema.parse(f.fotos),
  nota: f.nota,
  creado_por: f.creado_por,
  creado_el: f.creado_el.toISOString(),
  emitido_el: f.emitido_el,
  cobrado_el: f.cobrado_el,
  estado_por: f.estado_por,
});

export class CertificadosPostgres implements RepositorioCertificados {
  constructor(private readonly pool: Pool) {}

  async listar(presupuestoId: number) {
    const r = await this.pool.query<FilaCertificado>(
      "SELECT * FROM certificados WHERE presupuesto_id = $1 ORDER BY numero",
      [presupuestoId],
    );
    return r.rows.map(aCertificado);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaCertificado>("SELECT * FROM certificados WHERE id = $1", [id]);
    return r.rows[0] ? aCertificado(r.rows[0]) : null;
  }

  async crear(c: Omit<CertificadoGuardado, "id">) {
    try {
      const r = await this.pool.query<{ id: number }>(
        `INSERT INTO certificados (presupuesto_id, numero, version_numero, revision, estado, fecha, avances, fotos,
           nota, creado_por, creado_el, emitido_el, cobrado_el, estado_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [
          c.presupuesto_id,
          c.numero,
          c.version_numero,
          c.revision,
          c.estado,
          c.fecha,
          JSON.stringify(c.avances),
          JSON.stringify(c.fotos),
          c.nota,
          c.creado_por,
          c.creado_el,
          c.emitido_el,
          c.cobrado_el,
          c.estado_por,
        ],
      );
      return r.rows[0]!.id;
    } catch (error) {
      // 23505: ese número ya existe o ya hay un borrador (índice único). Igual que en memoria: null.
      if ((error as { code?: string }).code === "23505") return null;
      throw error;
    }
  }

  async guardar(revisionLeida: number, c: CertificadoGuardado) {
    const r = await this.pool.query(
      `UPDATE certificados SET revision = $3, estado = $4, fecha = $5, avances = $6, fotos = $7, nota = $8,
         emitido_el = $9, cobrado_el = $10, estado_por = $11
       WHERE id = $1 AND revision = $2`,
      [
        c.id,
        revisionLeida,
        c.revision,
        c.estado,
        c.fecha,
        JSON.stringify(c.avances),
        JSON.stringify(c.fotos),
        c.nota,
        c.emitido_el,
        c.cobrado_el,
        c.estado_por,
      ],
    );
    return r.rowCount === 1;
  }

  async borrar(id: number, revisionLeida: number) {
    const r = await this.pool.query("DELETE FROM certificados WHERE id = $1 AND revision = $2", [
      id,
      revisionLeida,
    ]);
    return r.rowCount === 1;
  }
}
