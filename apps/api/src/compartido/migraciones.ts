import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type pg from "pg";
import { enTransaccion } from "./postgres.ts";

/**
 * Aplica, en orden, los archivos `NNN_nombre.sql` de `carpeta` que todavía no se aplicaron.
 * Un candado de Postgres evita que dos procesos migren a la vez.
 */
export async function migrar(pool: pg.Pool, carpeta: string): Promise<string[]> {
  const archivos = (await readdir(carpeta)).filter((a) => /^\d{3}_[\w-]+\.sql$/.test(a)).sort();
  return enTransaccion(pool, async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(724151)");
    await c.query(`CREATE TABLE IF NOT EXISTS migraciones (
      nombre text PRIMARY KEY,
      aplicada_el timestamptz NOT NULL DEFAULT now()
    )`);
    const hechas = new Set(
      (await c.query<{ nombre: string }>("SELECT nombre FROM migraciones")).rows.map((r) => r.nombre),
    );
    const aplicadas: string[] = [];
    for (const archivo of archivos) {
      if (hechas.has(archivo)) continue;
      await c.query(await readFile(join(carpeta, archivo), "utf8"));
      await c.query("INSERT INTO migraciones (nombre) VALUES ($1)", [archivo]);
      aplicadas.push(archivo);
    }
    return aplicadas;
  });
}
