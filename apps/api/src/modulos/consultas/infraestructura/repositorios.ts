import type { Consulta } from "@asociados/shared";
import type { Pool } from "../../../compartido/postgres.ts";
import type { NuevaConsultaGuardada, RepositorioConsultas } from "../aplicacion/puertos.ts";

export class ConsultasEnMemoria implements RepositorioConsultas {
  private readonly lista: Consulta[] = [];

  async guardar(c: NuevaConsultaGuardada) {
    this.lista.unshift({ ...c, id: this.lista.length + 1 });
    this.lista.length = Math.min(this.lista.length, 5000);
  }

  async ultimas(cantidad: number) {
    return this.lista.slice(0, cantidad).map((c) => ({ ...c }));
  }
}

export class ConsultasPostgres implements RepositorioConsultas {
  constructor(private readonly pool: Pool) {}

  async guardar(c: NuevaConsultaGuardada) {
    await this.pool.query(
      "INSERT INTO consultas (fecha, origen, propiedad_id, lote_id) VALUES ($1, $2, $3, $4)",
      [c.fecha, c.origen, c.propiedad_id, c.lote_id],
    );
  }

  async ultimas(cantidad: number) {
    const r = await this.pool.query<Omit<Consulta, "fecha"> & { fecha: Date }>(
      "SELECT id, fecha, origen, propiedad_id, lote_id FROM consultas ORDER BY fecha DESC, id DESC LIMIT $1",
      [cantidad],
    );
    return r.rows.map((f) => ({ ...f, fecha: f.fecha.toISOString() }));
  }
}
