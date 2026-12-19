import type { PortalCliente } from "@asociados/shared";

/** El enlace de un proyecto: solo el hash del token, con quién y cuándo lo generó. */
export interface AccesoGuardado {
  proyecto_id: number;
  token_hash: string;
  creado_el: string;
  creado_por: string;
}

export interface RepositorioAccesosPortal {
  delProyecto(proyectoId: number): Promise<AccesoGuardado | null>;
  porHash(tokenHash: string): Promise<AccesoGuardado | null>;
  /** Reemplaza el enlace del proyecto, si había uno: el anterior deja de andar. */
  guardar(a: AccesoGuardado): Promise<void>;
  /** false si el proyecto no tenía enlace. */
  revocar(proyectoId: number): Promise<boolean>;
}

/** Puerto hacia proyectos: los datos, las etapas y los cobros, sin notas internas ni honorarios por etapa. */
export interface AvanceDeProyectos {
  avance(
    proyectoId: number,
  ): Promise<Pick<PortalCliente, "proyecto" | "etapas" | "pagos" | "totales"> | null>;
}

/** Puerto hacia obra: los certificados ya emitidos al cliente (los borradores no se muestran). */
export interface CertificadosParaElCliente {
  emitidos(proyectoId: number): Promise<PortalCliente["certificados"]>;
}

/** Puerto hacia seguimiento: solo las visitas marcadas para el cliente. */
export interface VisitasParaElCliente {
  visibles(proyectoId: number): Promise<PortalCliente["visitas"]>;
}

/** Puerto hacia los archivos privados de obra. */
export interface LectorFotos {
  leer(nombre: string): Promise<Buffer | null>;
}
