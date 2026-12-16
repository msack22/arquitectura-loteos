import type { Indices, VersionDetalle } from "@asociados/shared";
import type { PresupuestoGuardado, VersionGuardada } from "../dominio/presupuesto.ts";

export interface RepositorioPresupuestos {
  /** Los de un proyecto, del más viejo al más nuevo, con todas sus versiones. */
  listarDeProyecto(proyectoId: number): Promise<PresupuestoGuardado[]>;
  obtener(id: number): Promise<PresupuestoGuardado | null>;
  /** Crea el presupuesto con su primera versión. */
  crear(p: Omit<PresupuestoGuardado, "id">): Promise<number>;
  /** false si ese número de versión ya existe (otra persona creó una versión al mismo tiempo). */
  agregarVersion(id: number, v: VersionGuardada): Promise<boolean>;
  /**
   * Reemplaza la versión `v.numero` si su revisión guardada es `revisionLeida` (y guarda `v`, que trae la
   * revisión siguiente). false si otra persona la cambió antes.
   */
  guardarVersion(id: number, revisionLeida: number, v: VersionGuardada): Promise<boolean>;
}

/** Puerto hacia proyectos: lo que el presupuesto necesita mostrar del proyecto y de su cliente. */
export interface ConsultaProyectos {
  datos(id: number): Promise<{ id: number; nombre: string; cliente: string; ubicacion: string } | null>;
}

/** Puerto hacia índices: valores del ICC y CAC, y tipos de cambio. */
export interface LectorIndices {
  listar(): Promise<Indices>;
}

export interface DocumentoPresupuesto {
  proyecto: { nombre: string; cliente: string; ubicacion: string };
  titulo: string;
  version: VersionDetalle;
}

/** Arma el PDF del presupuesto para el cliente. */
export interface GeneradorPdf {
  presupuesto(doc: DocumentoPresupuesto): Promise<Buffer>;
}
