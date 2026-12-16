// Aplica las migraciones pendientes de apps/api/migraciones. Uso: npm run migrar -w @asociados/api
import { join } from "node:path";
import { migrar } from "../compartido/migraciones.ts";
import { crearPool } from "../compartido/postgres.ts";
import { cargarConfig } from "../config.ts";

const { DATABASE_URL } = cargarConfig();
if (!DATABASE_URL) throw new Error("Falta DATABASE_URL en .env");
const pool = crearPool(DATABASE_URL);
try {
  const aplicadas = await migrar(pool, join(import.meta.dirname, "..", "..", "migraciones"));
  console.log(aplicadas.length ? `Aplicadas: ${aplicadas.join(", ")}` : "La base ya estaba al día.");
} finally {
  await pool.end();
}
