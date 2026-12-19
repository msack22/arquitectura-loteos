import type { Asiento } from "@asociados/shared";
import type {
  AsientoGuardado,
  AsientoSinNumero,
  PendienteGuardado,
  VisitaGuardada,
} from "../dominio/seguimiento.ts";

export interface RepositorioVisitas {
  /** Las de un proyecto, de la más nueva a la más vieja. */
  listarDeProyecto(proyectoId: number): Promise<VisitaGuardada[]>;
  obtener(id: number): Promise<VisitaGuardada | null>;
  crear(v: Omit<VisitaGuardada, "id">): Promise<number>;
  /** Guarda `v` si la revisión guardada es `revisionLeida`. false si otra persona la cambió antes. */
  guardar(revisionLeida: number, v: VisitaGuardada): Promise<boolean>;
  borrar(id: number, revisionLeida: number): Promise<boolean>;
}

export interface RepositorioLibroObra {
  /** Los asientos de un proyecto, por tipo y número. */
  listarDeProyecto(proyectoId: number): Promise<AsientoGuardado[]>;
  obtener(id: number): Promise<AsientoGuardado | null>;
  /** Le da el número siguiente de su tipo en el proyecto, sin saltos ni repetidos. */
  crear(a: AsientoSinNumero): Promise<Pick<Asiento, "id" | "numero">>;
  /** Guarda la anulación si el asiento todavía no estaba anulado. */
  anular(a: AsientoGuardado): Promise<boolean>;
}

export interface RepositorioPendientes {
  listarDeProyecto(proyectoId: number): Promise<PendienteGuardado[]>;
  obtener(id: number): Promise<PendienteGuardado | null>;
  crear(p: Omit<PendienteGuardado, "id">): Promise<number>;
  guardar(revisionLeida: number, p: PendienteGuardado): Promise<boolean>;
  borrar(id: number, revisionLeida: number): Promise<boolean>;
}

/** Puerto hacia los archivos privados de obra: la foto tiene que estar subida antes de usarla. */
export interface ArchivosDeVisitas {
  existe(nombre: string): Promise<boolean>;
}

/** Puerto hacia proyectos: lo que el libro de obra muestra del proyecto (y su PDF). */
export interface DatosDeProyectos {
  datos(id: number): Promise<{ id: number; nombre: string; cliente: string; ubicacion: string } | null>;
}

export interface DocumentoLibroObra {
  proyecto: { nombre: string; cliente: string; ubicacion: string };
  asientos: AsientoGuardado[];
  /** Fecha de emisión del PDF. */
  hoy: string;
}

export interface GeneradorPdfLibroObra {
  libro(d: DocumentoLibroObra): Promise<Buffer>;
}
