import {
  PropiedadEntradaSchema,
  ROLES_COMERCIALES,
  slugificar,
  type Propiedad,
  type UsuarioSesion,
} from "@asociados/shared";
import { noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { validar } from "../../../compartido/validacion.ts";
import type { RepositorioPropiedades } from "./puertos.ts";

export class ListarPropiedades {
  constructor(private readonly repo: RepositorioPropiedades) {}

  ejecutar(): Promise<Propiedad[]> {
    return this.repo.listar();
  }
}

export class ObtenerPropiedad {
  constructor(private readonly repo: RepositorioPropiedades) {}

  async ejecutar(id: number): Promise<Propiedad> {
    const p = await this.repo.obtener(id);
    if (!p) throw noEncontrado("Esa propiedad no existe.");
    return p;
  }

  /** Para el módulo de loteos (puerto ConsultaPropiedades). */
  async esLoteo(id: number): Promise<boolean> {
    return (await this.repo.obtener(id))?.operacion === "loteo";
  }
}

/** Alta y edición desde el panel. El slug sale del título. */
export class GuardarPropiedad {
  constructor(private readonly repo: RepositorioPropiedades) {}

  async ejecutar(actor: UsuarioSesion | null, id: number | null, entrada: unknown): Promise<Propiedad> {
    exigirRol(actor, ROLES_COMERCIALES);
    const datos = validar(PropiedadEntradaSchema, entrada);
    const conSlug = { ...datos, slug: slugificar(datos.titulo) };
    if (id === null) return this.repo.crear(conSlug);
    const actualizada = await this.repo.actualizar(id, conSlug);
    if (!actualizada) throw noEncontrado("Esa propiedad no existe.");
    return actualizada;
  }
}
