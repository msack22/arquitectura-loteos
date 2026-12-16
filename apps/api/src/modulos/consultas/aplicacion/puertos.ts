import type { Consulta } from "@asociados/shared";

export type NuevaConsultaGuardada = Omit<Consulta, "id">;

export interface RepositorioConsultas {
  guardar(c: NuevaConsultaGuardada): Promise<void>;
  /** Las más recientes primero. */
  ultimas(cantidad: number): Promise<Consulta[]>;
}
