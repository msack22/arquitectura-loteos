import type { Certificado, Contacto, Indices } from "@asociados/shared";
import type { CertificadoGuardado } from "../dominio/certificado.ts";
import type { GastoGuardado } from "../dominio/gasto.ts";
import type { PresupuestoReferencia } from "../dominio/referencia.ts";

export interface RepositorioGastos {
  /** Los de un presupuesto, del más viejo al más nuevo, con los anulados. */
  listar(presupuestoId: number): Promise<GastoGuardado[]>;
  obtener(id: number): Promise<GastoGuardado | null>;
  agregar(g: Omit<GastoGuardado, "id">): Promise<number>;
  /** false si no existe o ya estaba anulado. */
  anular(id: number, anulado: NonNullable<GastoGuardado["anulado"]>): Promise<boolean>;
}

export interface RepositorioCertificados {
  /** Los de un presupuesto, por número. */
  listar(presupuestoId: number): Promise<CertificadoGuardado[]>;
  obtener(id: number): Promise<CertificadoGuardado | null>;
  /** null si ese número ya existe o ya hay un borrador (otra persona creó uno al mismo tiempo). */
  crear(c: Omit<CertificadoGuardado, "id">): Promise<number | null>;
  /** Guarda `c` si la revisión guardada es `revisionLeida`. false si otra persona lo cambió antes. */
  guardar(revisionLeida: number, c: CertificadoGuardado): Promise<boolean>;
  /** Borra el certificado si su revisión es `revisionLeida`. */
  borrar(id: number, revisionLeida: number): Promise<boolean>;
}

/** Puerto hacia presupuestos: cada presupuesto con sus versiones ya calculadas. */
export interface ConsultaPresupuestos {
  obtener(id: number): Promise<PresupuestoReferencia | null>;
  delProyecto(proyectoId: number): Promise<PresupuestoReferencia[]>;
}

/** Puerto hacia contactos (proveedores y contratistas). */
export interface DirectorioProveedores {
  obtener(id: number): Promise<Contacto | null>;
  listar(): Promise<Contacto[]>;
}

/** Puerto hacia índices: los tipos de cambio. */
export interface LectorTiposDeCambio {
  listar(): Promise<Indices>;
}

/** Puerto hacia los archivos de obra (las fotos van en el PDF del certificado). */
export interface LectorArchivos {
  leer(nombre: string): Promise<Buffer | null>;
}

export interface DocumentoCertificado {
  proyecto: { nombre: string; cliente: string; ubicacion: string };
  certificado: Certificado;
  /** Solo JPG y PNG (lo que el PDF puede mostrar), en el orden en que se cargaron. */
  fotos: Buffer[];
}

export interface GeneradorPdfCertificado {
  certificado(doc: DocumentoCertificado): Promise<Buffer>;
}
