import type { SerieIndice, TipoCambio, ValorIndice } from "@asociados/shared";
import type { Pool } from "../../../compartido/postgres.ts";
import type { RepositorioIndices } from "../aplicacion/puertos.ts";

const clave = (serie: string, periodo: string) => `${serie}|${periodo}`;

export class IndicesEnMemoria implements RepositorioIndices {
  private readonly valores = new Map<string, ValorIndice>();
  private readonly tipos = new Map<string, TipoCambio>();

  async listar() {
    return {
      valores: [...this.valores.values()]
        .map((v) => ({ ...v }))
        .sort((a, b) => a.serie.localeCompare(b.serie) || a.periodo.localeCompare(b.periodo)),
      tipos_cambio: [...this.tipos.values()]
        .map((t) => ({ ...t }))
        .sort((a, b) => a.fecha.localeCompare(b.fecha)),
    };
  }
  async guardarValor(v: ValorIndice) {
    this.valores.set(clave(v.serie, v.periodo), { ...v });
  }
  async borrarValor(serie: SerieIndice, periodo: string) {
    return this.valores.delete(clave(serie, periodo));
  }
  async guardarTipoCambio(tc: TipoCambio) {
    this.tipos.set(tc.fecha, { ...tc });
  }
  async borrarTipoCambio(fecha: string) {
    return this.tipos.delete(fecha);
  }
}

export class IndicesPostgres implements RepositorioIndices {
  constructor(private readonly pool: Pool) {}

  async listar() {
    const [valores, tipos] = await Promise.all([
      this.pool.query<ValorIndice>("SELECT serie, periodo, valor FROM indices ORDER BY serie, periodo"),
      this.pool.query<TipoCambio>("SELECT fecha, ars_por_usd FROM tipos_cambio ORDER BY fecha"),
    ]);
    return { valores: valores.rows, tipos_cambio: tipos.rows };
  }
  async guardarValor(v: ValorIndice, por: string) {
    await this.pool.query(
      `INSERT INTO indices (serie, periodo, valor, cargado_por) VALUES ($1, $2, $3, $4)
       ON CONFLICT (serie, periodo) DO UPDATE SET valor = $3, cargado_por = $4, cargado_el = now()`,
      [v.serie, v.periodo, v.valor, por],
    );
  }
  async borrarValor(serie: SerieIndice, periodo: string) {
    const r = await this.pool.query("DELETE FROM indices WHERE serie = $1 AND periodo = $2", [
      serie,
      periodo,
    ]);
    return r.rowCount === 1;
  }
  async guardarTipoCambio(tc: TipoCambio, por: string) {
    await this.pool.query(
      `INSERT INTO tipos_cambio (fecha, ars_por_usd, cargado_por) VALUES ($1, $2, $3)
       ON CONFLICT (fecha) DO UPDATE SET ars_por_usd = $2, cargado_por = $3, cargado_el = now()`,
      [tc.fecha, tc.ars_por_usd, por],
    );
  }
  async borrarTipoCambio(fecha: string) {
    const r = await this.pool.query("DELETE FROM tipos_cambio WHERE fecha = $1", [fecha]);
    return r.rowCount === 1;
  }
}
