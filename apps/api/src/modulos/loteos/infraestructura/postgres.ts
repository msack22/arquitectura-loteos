import type { DatosLoteo, EstadoLote, PresentacionLoteo, RegistroHistorial } from "@asociados/shared";
import { enTransaccion, type Pool } from "../../../compartido/postgres.ts";
import type { Anillos, LoteGuardado } from "../dominio/lote.ts";
import type { EditorLoteos } from "../aplicacion/puertos.ts";

interface FilaLote {
  id: string;
  manzana: string;
  numero: number;
  superficie_m2: number;
  precio_usd: number;
  estado: EstadoLote;
  reserva_vence_el: string | null;
  geometria: { coordinates: Anillos };
}

const SELECT_LOTE = `SELECT id, manzana, numero, superficie_m2, precio_usd, estado, reserva_vence_el,
  ST_AsGeoJSON(geom)::json AS geometria FROM lotes`;

const aLote = (f: FilaLote): LoteGuardado => ({
  id: f.id,
  manzana: f.manzana,
  lote: f.numero,
  superficie_m2: f.superficie_m2,
  precio_usd: f.precio_usd,
  estado: f.estado,
  reserva_vence_el: f.reserva_vence_el,
  anillos: f.geometria.coordinates,
});

/** Lotes en PostGIS: el polígono se guarda como `geometry(Polygon, 4326)` y se devuelve como GeoJSON. */
export class LoteosPostgres implements EditorLoteos {
  constructor(private readonly pool: Pool) {}

  async loteo(propiedadId: number) {
    const datos = await this.pool.query<DatosLoteo>(
      `SELECT nombre, localidad, altura_referencia_m, panoramas, calles, credito_calles, presentacion
       FROM loteos WHERE propiedad_id = $1`,
      [propiedadId],
    );
    if (!datos.rows[0]) return null;
    const lotes = await this.pool.query<FilaLote>(
      `${SELECT_LOTE} WHERE propiedad_id = $1 ORDER BY manzana, numero`,
      [propiedadId],
    );
    return { datos: datos.rows[0], lotes: lotes.rows.map(aLote) };
  }

  async guardarPresentacion(propiedadId: number, presentacion: PresentacionLoteo) {
    const r = await this.pool.query("UPDATE loteos SET presentacion = $2::jsonb WHERE propiedad_id = $1", [
      propiedadId,
      JSON.stringify(presentacion),
    ]);
    return (r.rowCount ?? 0) > 0;
  }

  async lote(propiedadId: number, loteId: string) {
    const r = await this.pool.query<FilaLote>(`${SELECT_LOTE} WHERE propiedad_id = $1 AND id = $2`, [
      propiedadId,
      loteId,
    ]);
    return r.rows[0] ? aLote(r.rows[0]) : null;
  }

  async guardarCambio(
    propiedadId: number,
    antes: LoteGuardado,
    despues: LoteGuardado,
    historial: RegistroHistorial[],
  ) {
    return enTransaccion(this.pool, async (c) => {
      // Bloqueo optimista: si alguien cambió el lote desde que se leyó, no se pisa su cambio.
      const r = await c.query(
        `UPDATE lotes SET estado = $3, precio_usd = $4, reserva_vence_el = $5
         WHERE propiedad_id = $1 AND id = $2
           AND estado = $6 AND precio_usd = $7 AND reserva_vence_el IS NOT DISTINCT FROM $8::date`,
        [
          propiedadId,
          antes.id,
          despues.estado,
          despues.precio_usd,
          despues.reserva_vence_el,
          antes.estado,
          antes.precio_usd,
          antes.reserva_vence_el,
        ],
      );
      if (r.rowCount !== 1) return false;
      await c.query(
        `INSERT INTO historial_lotes (propiedad_id, lote_id, fecha, usuario, campo, antes, despues)
         SELECT $1, $2, h.fecha, h.usuario, h.campo, h.antes, h.despues
         FROM jsonb_to_recordset($3::jsonb) AS h(fecha timestamptz, usuario text, campo text, antes text, despues text)`,
        [propiedadId, antes.id, JSON.stringify(historial)],
      );
      return true;
    });
  }

  async historial(propiedadId: number, loteId: string) {
    const r = await this.pool.query<Omit<RegistroHistorial, "fecha"> & { fecha: Date }>(
      `SELECT fecha, usuario, campo, antes, despues FROM historial_lotes
       WHERE propiedad_id = $1 AND lote_id = $2 ORDER BY fecha DESC, id DESC LIMIT 200`,
      [propiedadId, loteId],
    );
    return r.rows.map((f) => ({ ...f, fecha: f.fecha.toISOString() }));
  }

  async importar(propiedadId: number, datos: DatosLoteo, guardar: LoteGuardado[], borrar: string[]) {
    const filas = guardar.map((l) => ({
      id: l.id,
      manzana: l.manzana,
      numero: l.lote,
      superficie_m2: l.superficie_m2,
      precio_usd: l.precio_usd,
      estado: l.estado,
      reserva_vence_el: l.reserva_vence_el,
      geom: { type: "Polygon", coordinates: l.anillos },
    }));
    await enTransaccion(this.pool, async (c) => {
      await c.query(
        // La presentación solo se escribe al crear el loteo: al volver a importar el plano se conserva.
        `INSERT INTO loteos (propiedad_id, nombre, localidad, altura_referencia_m, panoramas, presentacion,
                             calles, credito_calles)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8)
         ON CONFLICT (propiedad_id) DO UPDATE
         SET nombre = EXCLUDED.nombre, localidad = EXCLUDED.localidad,
             altura_referencia_m = EXCLUDED.altura_referencia_m, panoramas = EXCLUDED.panoramas,
             calles = EXCLUDED.calles, credito_calles = EXCLUDED.credito_calles`,
        [
          propiedadId,
          datos.nombre,
          datos.localidad,
          datos.altura_referencia_m,
          JSON.stringify(datos.panoramas),
          JSON.stringify(datos.presentacion),
          JSON.stringify(datos.calles),
          datos.credito_calles,
        ],
      );
      await c.query("DELETE FROM lotes WHERE propiedad_id = $1 AND id = ANY($2::text[])", [
        propiedadId,
        borrar,
      ]);
      await c.query(
        `INSERT INTO lotes (propiedad_id, id, manzana, numero, superficie_m2, precio_usd, estado, reserva_vence_el, geom)
         SELECT $1, x.id, x.manzana, x.numero, x.superficie_m2, x.precio_usd, x.estado, x.reserva_vence_el,
                ST_SetSRID(ST_GeomFromGeoJSON(x.geom::text), 4326)
         FROM jsonb_to_recordset($2::jsonb) AS x(id text, manzana text, numero integer, superficie_m2 numeric,
              precio_usd numeric, estado text, reserva_vence_el date, geom jsonb)
         ON CONFLICT (propiedad_id, id) DO UPDATE SET
           manzana = EXCLUDED.manzana, numero = EXCLUDED.numero, superficie_m2 = EXCLUDED.superficie_m2,
           precio_usd = EXCLUDED.precio_usd, estado = EXCLUDED.estado,
           reserva_vence_el = EXCLUDED.reserva_vence_el, geom = EXCLUDED.geom`,
        [propiedadId, JSON.stringify(filas)],
      );
    });
  }
}
