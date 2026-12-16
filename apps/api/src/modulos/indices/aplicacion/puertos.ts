import type { Indices, SerieIndice, TipoCambio, ValorIndice } from "@asociados/shared";

/** Valores mensuales del ICC y del CAC, y tipo de cambio por día. Guardar un valor que ya existe lo reemplaza. */
export interface RepositorioIndices {
  /** Valores por serie y mes, y tipos de cambio por fecha, del más viejo al más nuevo. */
  listar(): Promise<Indices>;
  guardarValor(v: ValorIndice, por: string): Promise<void>;
  borrarValor(serie: SerieIndice, periodo: string): Promise<boolean>;
  guardarTipoCambio(tc: TipoCambio, por: string): Promise<void>;
  borrarTipoCambio(fecha: string): Promise<boolean>;
}
