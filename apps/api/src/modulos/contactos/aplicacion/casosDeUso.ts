import {
  ContactoEntradaSchema,
  ROLES_ARQUITECTURA,
  type Contacto,
  type UsuarioSesion,
} from "@asociados/shared";
import { noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { validar } from "../../../compartido/validacion.ts";
import type { RepositorioContactos } from "./puertos.ts";

const porNombre = new Intl.Collator("es", { sensitivity: "base" });

/** Clientes, contratistas y proveedores. Son datos personales: solo los ve quien trabaja en proyectos. */
export class ListarContactos {
  constructor(private readonly repo: RepositorioContactos) {}

  async ejecutar(actor: UsuarioSesion | null): Promise<Contacto[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return (await this.repo.listar()).sort((a, b) => porNombre.compare(a.nombre, b.nombre));
  }
}

export class GuardarContacto {
  constructor(private readonly repo: RepositorioContactos) {}

  async ejecutar(actor: UsuarioSesion | null, id: number | null, entrada: unknown): Promise<Contacto> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(ContactoEntradaSchema, entrada);
    if (id === null) return this.repo.crear(datos);
    const guardado = await this.repo.actualizar(id, datos);
    if (!guardado) throw noEncontrado("Ese contacto no existe.");
    return guardado;
  }
}
