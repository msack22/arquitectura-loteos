import {
  HonorarioEtapaSchema,
  type Cobro,
  type Etapa,
  type Hito,
  type ProyectoEntrada,
} from "@asociados/shared";
import { enTransaccion, type ClienteBase, type Pool } from "../../../compartido/postgres.ts";
import type { EditorProyectos, RepositorioHitos } from "../aplicacion/puertos.ts";
import type { ProyectoGuardado } from "../dominio/proyecto.ts";

interface FilaProyecto {
  id: number;
  version: number;
  nombre: string;
  cliente_id: number;
  ubicacion_tipo: "lote" | "direccion";
  propiedad_id: number | null;
  lote_id: string | null;
  direccion: string | null;
  localidad: string | null;
  tipo_obra: ProyectoGuardado["tipo_obra"];
  superficie_m2: number | null;
  estado: ProyectoGuardado["estado"];
  honorario_total_monto: number | null;
  honorario_total_moneda: "USD" | "ARS" | null;
  notas: string | null;
  creado_el: Date;
}

const aProyecto = (f: FilaProyecto): ProyectoGuardado => ({
  id: f.id,
  version: f.version,
  nombre: f.nombre,
  cliente_id: f.cliente_id,
  ubicacion:
    f.ubicacion_tipo === "lote"
      ? { tipo: "lote", propiedad_id: f.propiedad_id!, lote_id: f.lote_id! }
      : { tipo: "direccion", direccion: f.direccion!, localidad: f.localidad! },
  tipo_obra: f.tipo_obra,
  superficie_m2: f.superficie_m2,
  estado: f.estado,
  honorario_total:
    f.honorario_total_monto === null
      ? null
      : { monto: f.honorario_total_monto, moneda: f.honorario_total_moneda! },
  notas: f.notas,
  creado_el: f.creado_el.toISOString(),
});

/** Valores de las columnas del proyecto, en el orden de los parámetros $2..$14 de las consultas. */
function valoresProyecto(d: ProyectoEntrada) {
  const u = d.ubicacion;
  return [
    d.nombre,
    d.cliente_id,
    u.tipo,
    u.tipo === "lote" ? u.propiedad_id : null,
    u.tipo === "lote" ? u.lote_id : null,
    u.tipo === "direccion" ? u.direccion : null,
    u.tipo === "direccion" ? u.localidad : null,
    d.tipo_obra,
    d.superficie_m2,
    d.estado,
    d.honorario_total?.monto ?? null,
    d.honorario_total?.moneda ?? null,
    d.notas,
  ];
}

type FilaEtapa = Omit<Etapa, "honorario"> & { proyecto_id: number; honorario: unknown };

// Lo que sale de la base también se valida (un jsonb editado a mano no llega roto a la pantalla).
const aEtapa = ({ proyecto_id, honorario, ...e }: FilaEtapa): Etapa => (
  void proyecto_id,
  { ...e, honorario: honorario === null ? null : HonorarioEtapaSchema.parse(honorario) }
);

const SELECT_ETAPAS = `SELECT proyecto_id, clave, estado, inicio_el, fin_previsto_el, fin_el, honorario
  FROM etapas_proyecto`;

/** Sube la versión si coincide; false si otra persona guardó antes. */
async function tomarVersion(c: ClienteBase, id: number, version: number) {
  const r = await c.query(
    "UPDATE proyectos SET version = version + 1, actualizado_el = now() WHERE id = $1 AND version = $2",
    [id, version],
  );
  return r.rowCount === 1;
}

export class ProyectosPostgres implements EditorProyectos {
  constructor(private readonly pool: Pool) {}

  async listar() {
    const [proyectos, etapas] = await Promise.all([
      this.pool.query<FilaProyecto>("SELECT * FROM proyectos ORDER BY id"),
      this.pool.query<FilaEtapa>(`${SELECT_ETAPAS} ORDER BY proyecto_id, orden`),
    ]);
    const porProyecto = new Map<number, Etapa[]>();
    for (const f of etapas.rows) {
      porProyecto.set(f.proyecto_id, [...(porProyecto.get(f.proyecto_id) ?? []), aEtapa(f)]);
    }
    return proyectos.rows.map((f) => ({ proyecto: aProyecto(f), etapas: porProyecto.get(f.id) ?? [] }));
  }

  async obtener(id: number) {
    const p = await this.pool.query<FilaProyecto>("SELECT * FROM proyectos WHERE id = $1", [id]);
    if (!p.rows[0]) return null;
    const [etapas, cobros] = await Promise.all([
      this.pool.query<FilaEtapa>(`${SELECT_ETAPAS} WHERE proyecto_id = $1 ORDER BY orden`, [id]),
      this.pool.query<Cobro>(
        `SELECT id, etapa, fecha, monto, moneda, medio, nota, registrado_por FROM cobros_honorarios
         WHERE proyecto_id = $1 AND anulado_el IS NULL ORDER BY id`,
        [id],
      ),
    ]);
    return { proyecto: aProyecto(p.rows[0]), etapas: etapas.rows.map(aEtapa), cobros: cobros.rows };
  }

  async crear(datos: ProyectoEntrada, etapas: Etapa[], creadoEl: string) {
    return enTransaccion(this.pool, async (c) => {
      const r = await c.query<{ id: number }>(
        `INSERT INTO proyectos (creado_el, nombre, cliente_id, ubicacion_tipo, propiedad_id, lote_id, direccion,
           localidad, tipo_obra, superficie_m2, estado, honorario_total_monto, honorario_total_moneda, notas)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [creadoEl, ...valoresProyecto(datos)],
      );
      const id = r.rows[0]!.id;
      await c.query(
        `INSERT INTO etapas_proyecto (proyecto_id, clave, orden, estado, inicio_el, fin_previsto_el, fin_el, honorario)
         SELECT $1, e.clave, e.orden, e.estado, e.inicio_el, e.fin_previsto_el, e.fin_el,
                NULLIF(e.honorario, 'null'::jsonb)
         FROM jsonb_to_recordset($2::jsonb) AS e(clave text, orden smallint, estado text, inicio_el date,
              fin_previsto_el date, fin_el date, honorario jsonb)`,
        [id, JSON.stringify(etapas.map((e, orden) => ({ ...e, orden })))],
      );
      return id;
    });
  }

  async actualizar(id: number, version: number, datos: ProyectoEntrada) {
    const r = await this.pool.query(
      `UPDATE proyectos SET nombre = $2, cliente_id = $3, ubicacion_tipo = $4, propiedad_id = $5, lote_id = $6,
         direccion = $7, localidad = $8, tipo_obra = $9, superficie_m2 = $10, estado = $11,
         honorario_total_monto = $12, honorario_total_moneda = $13, notas = $14,
         version = version + 1, actualizado_el = now()
       WHERE id = $1 AND version = $15`,
      [id, ...valoresProyecto(datos), version],
    );
    return r.rowCount === 1;
  }

  async guardarEtapa(id: number, version: number, e: Etapa) {
    return enTransaccion(this.pool, async (c) => {
      if (!(await tomarVersion(c, id, version))) return false;
      await c.query(
        `UPDATE etapas_proyecto SET estado = $3, inicio_el = $4, fin_previsto_el = $5, fin_el = $6, honorario = $7
         WHERE proyecto_id = $1 AND clave = $2`,
        [
          id,
          e.clave,
          e.estado,
          e.inicio_el,
          e.fin_previsto_el,
          e.fin_el,
          e.honorario && JSON.stringify(e.honorario),
        ],
      );
      return true;
    });
  }

  async agregarCobro(id: number, version: number, cobro: Omit<Cobro, "id">) {
    return enTransaccion(this.pool, async (c) => {
      if (!(await tomarVersion(c, id, version))) return false;
      await c.query(
        `INSERT INTO cobros_honorarios (proyecto_id, etapa, fecha, monto, moneda, medio, nota, registrado_por)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          cobro.etapa,
          cobro.fecha,
          cobro.monto,
          cobro.moneda,
          cobro.medio,
          cobro.nota,
          cobro.registrado_por,
        ],
      );
      return true;
    });
  }

  async anularCobro(id: number, cobroId: number, por: string, cuando: string) {
    const r = await this.pool.query(
      `UPDATE cobros_honorarios SET anulado_por = $3, anulado_el = $4
       WHERE proyecto_id = $1 AND id = $2 AND anulado_el IS NULL`,
      [id, cobroId, por, cuando],
    );
    return r.rowCount === 1;
  }
}

export class HitosPostgres implements RepositorioHitos {
  constructor(private readonly pool: Pool) {}

  async listar(proyectoId: number) {
    const r = await this.pool.query<Hito>(
      `SELECT id, fecha, titulo, detalle, registrado_por FROM hitos_proyecto
       WHERE proyecto_id = $1 ORDER BY fecha, id`,
      [proyectoId],
    );
    return r.rows;
  }

  async agregar(proyectoId: number, h: Omit<Hito, "id">) {
    const r = await this.pool.query<Hito>(
      `INSERT INTO hitos_proyecto (proyecto_id, fecha, titulo, detalle, registrado_por) VALUES ($1, $2, $3, $4, $5)
       RETURNING id, fecha, titulo, detalle, registrado_por`,
      [proyectoId, h.fecha, h.titulo, h.detalle, h.registrado_por],
    );
    return r.rows[0]!;
  }

  async borrar(proyectoId: number, hitoId: number) {
    const r = await this.pool.query("DELETE FROM hitos_proyecto WHERE proyecto_id = $1 AND id = $2", [
      proyectoId,
      hitoId,
    ]);
    return r.rowCount === 1;
  }
}
