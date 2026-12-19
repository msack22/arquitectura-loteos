import type { CobroAlquiler, Contrato } from "@asociados/shared";
import type { ValoresIndice } from "../dominio/alquileres.ts";

export interface RepositorioContratos {
  /** Todos, del más nuevo al más viejo. */
  listar(): Promise<Contrato[]>;
  obtener(id: number): Promise<Contrato | null>;
  crear(c: Omit<Contrato, "id">): Promise<number>;
  /** Guarda `c` si la revisión guardada es `revisionLeida`. false si otra persona lo cambió antes. */
  guardar(revisionLeida: number, c: Contrato): Promise<boolean>;
  /** El caso de uso controla antes que no tenga cobros (en Postgres, la base también lo impide). */
  borrar(id: number, revisionLeida: number): Promise<boolean>;
}

export interface RepositorioCobrosAlquiler {
  /** Los de un contrato, por mes. */
  delContrato(contratoId: number): Promise<CobroAlquiler[]>;
  /** Los de todos los contratos (para los avisos del panel). */
  todos(): Promise<CobroAlquiler[]>;
  obtener(id: number): Promise<CobroAlquiler | null>;
  /** null si ese mes del contrato ya tiene un cobro. */
  crear(c: Omit<CobroAlquiler, "id">): Promise<number | null>;
  borrar(id: number): Promise<boolean>;
}

/** Puerto hacia los índices: los valores del ICL y el IPC cargados en el panel. */
export interface FuenteIndicesAlquiler {
  valores(): Promise<ValoresIndice>;
}

/** Puerto hacia propiedades: el contrato puede apuntar a una propiedad publicada. */
export interface PropiedadesDelAlquiler {
  existe(id: number): Promise<boolean>;
}
