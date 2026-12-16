import type { Contacto, ContactoEntrada } from "@asociados/shared";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioContactos } from "../aplicacion/puertos.ts";

export class ContactosEnMemoria implements RepositorioContactos {
  private readonly lista = new Map<number, Contacto>();
  private ultimo = 0;

  async listar() {
    return [...this.lista.values()].map((c) => ({ ...c }));
  }
  async obtener(id: number) {
    const c = this.lista.get(id);
    return c ? { ...c } : null;
  }
  async crear(datos: ContactoEntrada) {
    const c = { ...datos, id: ++this.ultimo };
    this.lista.set(c.id, c);
    return { ...c };
  }
  async actualizar(id: number, datos: ContactoEntrada) {
    if (!this.lista.has(id)) return null;
    const c = { ...datos, id };
    this.lista.set(id, c);
    return { ...c };
  }
}

const COLUMNAS = "id, tipo, nombre, telefono, email, cuit, notas";

export class ContactosPostgres implements RepositorioContactos {
  constructor(private readonly pool: Pool) {}

  async listar() {
    return (await this.pool.query<Contacto>(`SELECT ${COLUMNAS} FROM contactos ORDER BY id`)).rows;
  }
  async obtener(id: number) {
    const r = await this.pool.query<Contacto>(`SELECT ${COLUMNAS} FROM contactos WHERE id = $1`, [id]);
    return r.rows[0] ?? null;
  }
  async crear(c: ContactoEntrada) {
    const r = await this.pool.query<Contacto>(
      `INSERT INTO contactos (tipo, nombre, telefono, email, cuit, notas) VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${COLUMNAS}`,
      [c.tipo, c.nombre, c.telefono, c.email, c.cuit, c.notas],
    );
    return r.rows[0]!;
  }
  async actualizar(id: number, c: ContactoEntrada) {
    const r = await this.pool.query<Contacto>(
      `UPDATE contactos SET tipo = $2, nombre = $3, telefono = $4, email = $5, cuit = $6, notas = $7,
         actualizado_el = now()
       WHERE id = $1 RETURNING ${COLUMNAS}`,
      [id, c.tipo, c.nombre, c.telefono, c.email, c.cuit, c.notas],
    );
    return r.rows[0] ?? null;
  }
}
