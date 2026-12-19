import {
  ArchivoObraSchema,
  PasoTramiteSchema,
  RequisitoSchema,
  type EstadoTramite,
  type Moneda,
  type PlantillaTramite,
  type PlantillaTramiteEntrada,
} from "@asociados/shared";
import { z } from "zod";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioPlantillasTramite, RepositorioTramites } from "../aplicacion/puertos.ts";
import { ordenPlantillas, type TramiteGuardado } from "../dominio/tramite.ts";

// jsonb: se valida al leer (un cambio a mano en la base no llega roto a la app).
const RequisitosPlantilla = z.array(z.string());
const Requisitos = z.array(RequisitoSchema);
const Documentos = z.array(ArchivoObraSchema);
const Historial = z.array(PasoTramiteSchema);

interface FilaPlantilla {
  id: number;
  revision: number;
  municipio: string;
  nombre: string;
  ente: string;
  descripcion: string | null;
  requisitos: unknown;
  vigencia_dias: number | null;
  activa: boolean;
}

const aPlantilla = (f: FilaPlantilla): PlantillaTramite => ({
  id: f.id,
  revision: f.revision,
  municipio: f.municipio,
  nombre: f.nombre,
  ente: f.ente,
  descripcion: f.descripcion,
  requisitos: RequisitosPlantilla.parse(f.requisitos),
  vigencia_dias: f.vigencia_dias,
  activa: f.activa,
});

const valoresPlantilla = (p: PlantillaTramiteEntrada) => [
  p.municipio,
  p.nombre,
  p.ente,
  p.descripcion,
  JSON.stringify(p.requisitos),
  p.vigencia_dias,
  p.activa,
];

export class PlantillasTramitePostgres implements RepositorioPlantillasTramite {
  constructor(private readonly pool: Pool) {}

  async listar() {
    const r = await this.pool.query<FilaPlantilla>("SELECT * FROM plantillas_tramite");
    return r.rows.map(aPlantilla).sort(ordenPlantillas);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaPlantilla>("SELECT * FROM plantillas_tramite WHERE id = $1", [id]);
    return r.rows[0] ? aPlantilla(r.rows[0]) : null;
  }

  async crear(p: PlantillaTramiteEntrada) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO plantillas_tramite (revision, municipio, nombre, ente, descripcion, requisitos, vigencia_dias, activa)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      valoresPlantilla(p),
    );
    return r.rows[0]!.id;
  }

  async guardar(id: number, revisionLeida: number, p: PlantillaTramiteEntrada) {
    const r = await this.pool.query(
      `UPDATE plantillas_tramite SET municipio = $1, nombre = $2, ente = $3, descripcion = $4, requisitos = $5,
         vigencia_dias = $6, activa = $7, revision = revision + 1
       WHERE id = $8 AND revision = $9`,
      [...valoresPlantilla(p), id, revisionLeida],
    );
    return r.rowCount === 1;
  }
}

interface FilaTramite {
  id: number;
  proyecto_id: number;
  plantilla_id: number | null;
  revision: number;
  municipio: string;
  nombre: string;
  ente: string;
  descripcion: string | null;
  vigencia_dias: number | null;
  estado: EstadoTramite;
  expediente: string | null;
  presentado_el: string | null;
  vence_el: string | null;
  resuelto_el: string | null;
  tasa_moneda: Moneda | null;
  tasa_monto: number | null;
  tasa_pagada_el: string | null;
  requisitos: unknown;
  documentos: unknown;
  historial: unknown;
  nota: string | null;
  creado_por: string;
  creado_el: Date;
}

const aTramite = (f: FilaTramite): TramiteGuardado => ({
  id: f.id,
  proyecto_id: f.proyecto_id,
  plantilla_id: f.plantilla_id,
  revision: f.revision,
  municipio: f.municipio,
  nombre: f.nombre,
  ente: f.ente,
  descripcion: f.descripcion,
  vigencia_dias: f.vigencia_dias,
  estado: f.estado,
  expediente: f.expediente,
  presentado_el: f.presentado_el,
  vence_el: f.vence_el,
  resuelto_el: f.resuelto_el,
  tasa: f.tasa_moneda === null ? null : { moneda: f.tasa_moneda, monto: f.tasa_monto! },
  tasa_pagada_el: f.tasa_pagada_el,
  requisitos: Requisitos.parse(f.requisitos),
  documentos: Documentos.parse(f.documentos),
  historial: Historial.parse(f.historial),
  nota: f.nota,
  creado_por: f.creado_por,
  creado_el: f.creado_el.toISOString(),
});

/** Lo que cambia después del alta (en el mismo orden que las columnas del UPDATE). */
const cambiantes = (t: Omit<TramiteGuardado, "id">) => [
  t.revision,
  t.estado,
  t.expediente,
  t.presentado_el,
  t.vence_el,
  t.resuelto_el,
  t.tasa?.moneda ?? null,
  t.tasa?.monto ?? null,
  t.tasa_pagada_el,
  JSON.stringify(t.requisitos),
  JSON.stringify(t.documentos),
  JSON.stringify(t.historial),
  t.nota,
];

export class TramitesPostgres implements RepositorioTramites {
  constructor(private readonly pool: Pool) {}

  async listarDeProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaTramite>(
      "SELECT * FROM tramites WHERE proyecto_id = $1 ORDER BY id",
      [proyectoId],
    );
    return r.rows.map(aTramite);
  }

  async listarPorVencer(hasta: string) {
    const r = await this.pool.query<FilaTramite>(
      `SELECT * FROM tramites
       WHERE vence_el IS NOT NULL AND vence_el <= $1 AND estado NOT IN ('aprobado', 'rechazado', 'no_corresponde')
       ORDER BY vence_el, id`,
      [hasta],
    );
    return r.rows.map(aTramite);
  }

  async obtener(id: number) {
    const r = await this.pool.query<FilaTramite>("SELECT * FROM tramites WHERE id = $1", [id]);
    return r.rows[0] ? aTramite(r.rows[0]) : null;
  }

  async crear(t: Omit<TramiteGuardado, "id">) {
    const r = await this.pool.query<{ id: number }>(
      `INSERT INTO tramites (revision, estado, expediente, presentado_el, vence_el, resuelto_el, tasa_moneda,
         tasa_monto, tasa_pagada_el, requisitos, documentos, historial, nota,
         proyecto_id, plantilla_id, municipio, nombre, ente, descripcion, vigencia_dias, creado_por, creado_el)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)
       RETURNING id`,
      [
        ...cambiantes(t),
        t.proyecto_id,
        t.plantilla_id,
        t.municipio,
        t.nombre,
        t.ente,
        t.descripcion,
        t.vigencia_dias,
        t.creado_por,
        t.creado_el,
      ],
    );
    return r.rows[0]!.id;
  }

  async guardar(revisionLeida: number, t: TramiteGuardado) {
    const r = await this.pool.query(
      `UPDATE tramites SET revision = $1, estado = $2, expediente = $3, presentado_el = $4, vence_el = $5,
         resuelto_el = $6, tasa_moneda = $7, tasa_monto = $8, tasa_pagada_el = $9, requisitos = $10,
         documentos = $11, historial = $12, nota = $13
       WHERE id = $14 AND revision = $15`,
      [...cambiantes(t), t.id, revisionLeida],
    );
    return r.rowCount === 1;
  }

  async borrar(id: number, revisionLeida: number) {
    const r = await this.pool.query("DELETE FROM tramites WHERE id = $1 AND revision = $2", [
      id,
      revisionLeida,
    ]);
    return r.rowCount === 1;
  }
}
