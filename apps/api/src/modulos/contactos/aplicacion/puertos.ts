import type { Contacto, ContactoEntrada } from "@asociados/shared";

export interface RepositorioContactos {
  listar(): Promise<Contacto[]>;
  obtener(id: number): Promise<Contacto | null>;
  crear(c: ContactoEntrada): Promise<Contacto>;
  /** null si no existe. */
  actualizar(id: number, c: ContactoEntrada): Promise<Contacto | null>;
}
