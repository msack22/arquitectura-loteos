import pg from "pg";

// Las columnas `date` se leen como texto AAAA-MM-DD (sin convertir a Date con la zona del servidor).
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);
// `numeric` llega como texto; los montos de este sistema entran sin problema en un número de JS.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));

export type Pool = pg.Pool;
export type ClienteBase = pg.Pool | pg.PoolClient;

export function crearPool(url: string): pg.Pool {
  return new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 5000 });
}

/** Unit of Work: todo lo de `trabajo` se guarda junto o no se guarda nada. */
export async function enTransaccion<T>(pool: pg.Pool, trabajo: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");
    const resultado = await trabajo(cliente);
    await cliente.query("COMMIT");
    return resultado;
  } catch (error) {
    await cliente.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    cliente.release();
  }
}
