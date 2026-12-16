import type { Propiedad, PropiedadEntrada } from "@asociados/shared";

export type DatosPropiedad = PropiedadEntrada & { slug: string };

export interface RepositorioPropiedades {
  listar(): Promise<Propiedad[]>;
  obtener(id: number): Promise<Propiedad | null>;
  crear(datos: DatosPropiedad): Promise<Propiedad>;
  /** null si no existe. */
  actualizar(id: number, datos: DatosPropiedad): Promise<Propiedad | null>;
}
