import type { Pool } from "../../../compartido/postgres.ts";
import type { AccesoGuardado, RepositorioAccesosPortal } from "../aplicacion/puertos.ts";

export class AccesosPortalEnMemoria implements RepositorioAccesosPortal {
  private readonly filas = new Map<number, AccesoGuardado>();

  async delProyecto(proyectoId: number) {
    const a = this.filas.get(proyectoId);
    return a ? { ...a } : null;
  }
  async porHash(tokenHash: string) {
    const a = [...this.filas.values()].find((x) => x.token_hash === tokenHash);
    return a ? { ...a } : null;
  }
  async guardar(a: AccesoGuardado) {
    this.filas.set(a.proyecto_id, { ...a });
  }
  async revocar(proyectoId: number) {
    return this.filas.delete(proyectoId);
  }
}

interface FilaAcceso {
  proyecto_id: number;
  token_hash: string;
  creado_el: Date;
  creado_por: string;
}

const aAcceso = (f: FilaAcceso): AccesoGuardado => ({ ...f, creado_el: f.creado_el.toISOString() });

export class AccesosPortalPostgres implements RepositorioAccesosPortal {
  constructor(private readonly pool: Pool) {}

  async delProyecto(proyectoId: number) {
    const r = await this.pool.query<FilaAcceso>("SELECT * FROM accesos_portal WHERE proyecto_id = $1", [
      proyectoId,
    ]);
    return r.rows[0] ? aAcceso(r.rows[0]) : null;
  }

  async porHash(tokenHash: string) {
    const r = await this.pool.query<FilaAcceso>("SELECT * FROM accesos_portal WHERE token_hash = $1", [
      tokenHash,
    ]);
    return r.rows[0] ? aAcceso(r.rows[0]) : null;
  }

  async guardar(a: AccesoGuardado) {
    await this.pool.query(
      `INSERT INTO accesos_portal (proyecto_id, token_hash, creado_el, creado_por) VALUES ($1, $2, $3, $4)
       ON CONFLICT (proyecto_id) DO UPDATE
         SET token_hash = EXCLUDED.token_hash, creado_el = EXCLUDED.creado_el, creado_por = EXCLUDED.creado_por`,
      [a.proyecto_id, a.token_hash, a.creado_el, a.creado_por],
    );
  }

  async revocar(proyectoId: number) {
    const r = await this.pool.query("DELETE FROM accesos_portal WHERE proyecto_id = $1", [proyectoId]);
    return (r.rowCount ?? 0) > 0;
  }
}
