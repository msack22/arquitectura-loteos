import type { PlantillaTramite, PlantillaTramiteEntrada } from "@asociados/shared";
import type { TramiteGuardado } from "../dominio/tramite.ts";

export interface RepositorioPlantillasTramite {
  /** Por municipio y nombre. */
  listar(): Promise<PlantillaTramite[]>;
  obtener(id: number): Promise<PlantillaTramite | null>;
  crear(p: PlantillaTramiteEntrada): Promise<number>;
  /** Guarda si la revisión guardada es `revisionLeida`; suma uno a la revisión. */
  guardar(id: number, revisionLeida: number, p: PlantillaTramiteEntrada): Promise<boolean>;
}

export interface RepositorioTramites {
  /** Los de un proyecto, del más viejo al más nuevo. */
  listarDeProyecto(proyectoId: number): Promise<TramiteGuardado[]>;
  /** Los abiertos (no aprobados, rechazados ni descartados) que vencen hasta `hasta`, incluidos los vencidos. */
  listarPorVencer(hasta: string): Promise<TramiteGuardado[]>;
  obtener(id: number): Promise<TramiteGuardado | null>;
  crear(t: Omit<TramiteGuardado, "id">): Promise<number>;
  /** Guarda `t` si la revisión guardada es `revisionLeida`. false si otra persona lo cambió antes. */
  guardar(revisionLeida: number, t: TramiteGuardado): Promise<boolean>;
  borrar(id: number, revisionLeida: number): Promise<boolean>;
}

/** Puerto hacia proyectos: alcanza con el nombre para mostrar de qué obra es cada trámite. */
export interface DirectorioProyectos {
  nombre(id: number): Promise<string | null>;
}
