import {
  CambioEstadoPlanoSchema,
  EditarPlanoSchema,
  NuevaVersionPlanoSchema,
  NuevoPlanoSchema,
  ROLES_ARQUITECTURA,
  type Plano,
  type UsuarioSesion,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import {
  agregarVersion,
  cambiarEstadoVersion,
  editarPlano,
  nuevoPlano,
  type PlanoGuardado,
} from "../dominio/plano.ts";
import type { ArchivosDePlanos, NombresDeProyectos, RepositorioPlanos } from "./puertos.ts";

export interface DependenciasPlanos {
  planos: RepositorioPlanos;
  archivos: ArchivosDePlanos;
  proyectos: NombresDeProyectos;
  reloj: Reloj;
}

class BasePlanos {
  constructor(protected readonly d: DependenciasPlanos) {}

  protected async plano(id: number): Promise<PlanoGuardado> {
    const p = await this.d.planos.obtener(id);
    if (!p) throw noEncontrado("Ese plano no existe.");
    return p;
  }

  protected async nombreProyecto(id: number): Promise<string> {
    const nombre = await this.d.proyectos.nombre(id);
    if (nombre === null) throw noEncontrado("Ese proyecto no existe.");
    return nombre;
  }

  /** El PDF se sube antes (POST /api/panel/archivos/planos): acá solo se confirma que esté. */
  protected async exigirArchivo(nombre: string) {
    if (!(await this.d.archivos.existe(nombre))) {
      throw new ErrorDeDominio("No encontramos ese PDF. Subilo de nuevo.", "archivo_inexistente", 422);
    }
  }

  protected contexto(usuario: UsuarioSesion) {
    return { por: usuario.nombre, ahora: this.d.reloj.ahora().toISOString() };
  }

  /** Para mostrar, la versión más nueva primero. */
  protected aPlano(p: PlanoGuardado, proyecto: string): Plano {
    return {
      id: p.id,
      proyecto: { id: p.proyecto_id, nombre: proyecto },
      nombre: p.nombre,
      categoria: p.categoria,
      revision: p.revision,
      versiones: [...p.versiones].reverse(),
    };
  }
}

export class PlanosDelProyecto extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<Plano[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const nombre = await this.nombreProyecto(proyectoId);
    return (await this.d.planos.listarDeProyecto(proyectoId)).map((p) => this.aPlano(p, nombre));
  }
}

export class CrearPlano extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Plano> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(NuevoPlanoSchema, entrada);
    const nombre = await this.nombreProyecto(proyectoId);
    await this.exigirArchivo(datos.archivo);
    const nuevo = nuevoPlano(datos, { ...this.contexto(usuario), proyectoId });
    const id = await this.d.planos.crear(nuevo);
    return this.aPlano({ ...nuevo, id }, nombre);
  }
}

export class VerPlano extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<Plano> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const p = await this.plano(id);
    return this.aPlano(p, await this.nombreProyecto(p.proyecto_id));
  }
}

export class EditarPlano extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Plano> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(EditarPlanoSchema, entrada);
    const p = await this.plano(id);
    if (p.revision !== revision) throw conflicto();
    const nuevo = editarPlano(p, datos);
    if (!(await this.d.planos.guardar(revision, nuevo))) throw conflicto();
    return this.aPlano(nuevo, await this.nombreProyecto(p.proyecto_id));
  }
}

export class SubirVersionPlano extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Plano> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(NuevaVersionPlanoSchema, entrada);
    const p = await this.plano(id);
    if (p.revision !== revision) throw conflicto();
    await this.exigirArchivo(datos.archivo);
    const nuevo = agregarVersion(p, datos, this.contexto(usuario));
    if (!(await this.d.planos.guardar(revision, nuevo))) throw conflicto();
    return this.aPlano(nuevo, await this.nombreProyecto(p.proyecto_id));
  }
}

/** El estado de una versión: el número de versión va en la ruta. */
export class CambiarEstadoVersionPlano extends BasePlanos {
  async ejecutar(actor: UsuarioSesion | null, id: number, numero: number, entrada: unknown): Promise<Plano> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...cambio } = validar(CambioEstadoPlanoSchema, entrada);
    const p = await this.plano(id);
    if (p.revision !== revision) throw conflicto();
    const nuevo = cambiarEstadoVersion(p, numero, cambio, {
      por: usuario.nombre,
      hoy: fechaEnArgentina(this.d.reloj.ahora()),
    });
    if (!(await this.d.planos.guardar(revision, nuevo))) throw conflicto();
    return this.aPlano(nuevo, await this.nombreProyecto(p.proyecto_id));
  }
}
