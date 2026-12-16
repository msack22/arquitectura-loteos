import type { Rol } from "@asociados/shared";
import type { Pool } from "../../../compartido/postgres.ts";
import type { Sesion, Usuario } from "../dominio/usuario.ts";
import type { RepositorioSesiones, RepositorioUsuarios } from "../aplicacion/puertos.ts";

const COLUMNAS_USUARIO = "id, email, nombre, rol, hash, activo";

export class UsuariosPostgres implements RepositorioUsuarios {
  constructor(private readonly pool: Pool) {}

  async porEmail(email: string) {
    const r = await this.pool.query<Usuario>(`SELECT ${COLUMNAS_USUARIO} FROM usuarios WHERE email = $1`, [
      email,
    ]);
    return r.rows[0] ?? null;
  }

  async porId(id: number) {
    const r = await this.pool.query<Usuario>(`SELECT ${COLUMNAS_USUARIO} FROM usuarios WHERE id = $1`, [id]);
    return r.rows[0] ?? null;
  }

  async crear(d: { email: string; nombre: string; rol: Rol; hash: string }) {
    const r = await this.pool.query<Usuario>(
      `INSERT INTO usuarios (email, nombre, rol, hash) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNAS_USUARIO}`,
      [d.email, d.nombre, d.rol, d.hash],
    );
    return r.rows[0]!;
  }
}

interface FilaSesion {
  hash_token: string;
  usuario_id: number;
  csrf: string;
  creada_el: Date;
  usada_el: Date;
}

export class SesionesPostgres implements RepositorioSesiones {
  constructor(private readonly pool: Pool) {}

  async guardar(s: Sesion) {
    await this.pool.query(
      "INSERT INTO sesiones (hash_token, usuario_id, csrf, creada_el, usada_el) VALUES ($1, $2, $3, $4, $5)",
      [s.hashToken, s.usuarioId, s.csrf, s.creadaEl, s.usadaEl],
    );
  }

  async obtener(hash: string) {
    const r = await this.pool.query<FilaSesion>("SELECT * FROM sesiones WHERE hash_token = $1", [hash]);
    const f = r.rows[0];
    return f
      ? {
          hashToken: f.hash_token,
          usuarioId: f.usuario_id,
          csrf: f.csrf,
          creadaEl: f.creada_el,
          usadaEl: f.usada_el,
        }
      : null;
  }

  async marcarUso(hash: string, cuando: Date) {
    await this.pool.query("UPDATE sesiones SET usada_el = $2 WHERE hash_token = $1", [hash, cuando]);
  }

  async borrar(hash: string) {
    await this.pool.query("DELETE FROM sesiones WHERE hash_token = $1", [hash]);
  }
}
