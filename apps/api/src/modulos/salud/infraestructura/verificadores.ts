import pg from "pg";
import type { EstadoComponente } from "@asociados/shared";
import type { VerificadorBase } from "../aplicacion/puertos.ts";

/** Se usa mientras no haya DATABASE_URL (por ejemplo, sin Docker en la máquina). */
export class VerificadorSinBase implements VerificadorBase {
  async verificar(): Promise<EstadoComponente> {
    return "sin_configurar";
  }
}

/** Comprueba que Postgres responda y tenga PostGIS. */
export class VerificadorPostgres implements VerificadorBase {
  constructor(private readonly url: string) {}

  async verificar(): Promise<EstadoComponente> {
    const cliente = new pg.Client({ connectionString: this.url, connectionTimeoutMillis: 2000 });
    try {
      await cliente.connect();
      await cliente.query("SELECT postgis_version()");
      return "ok";
    } catch {
      return "error";
    } finally {
      await cliente.end().catch(() => undefined);
    }
  }
}
