import type { PlanoGuardado } from "../dominio/plano.ts";

export interface RepositorioPlanos {
  /** Los de un proyecto, en el orden en que se cargaron. */
  listarDeProyecto(proyectoId: number): Promise<PlanoGuardado[]>;
  obtener(id: number): Promise<PlanoGuardado | null>;
  crear(p: Omit<PlanoGuardado, "id">): Promise<number>;
  /** Guarda `p` si la revisión guardada es `revisionLeida`. false si otra persona lo cambió antes. */
  guardar(revisionLeida: number, p: PlanoGuardado): Promise<boolean>;
}

/** Puerto hacia los archivos privados: el PDF tiene que estar subido antes de usarlo como versión. */
export interface ArchivosDePlanos {
  existe(nombre: string): Promise<boolean>;
}

/** Puerto hacia proyectos. */
export interface NombresDeProyectos {
  nombre(id: number): Promise<string | null>;
}
