import {
  AnularAsientoSchema,
  DatosPendienteSchema,
  DatosVisitaSchema,
  GuardarPendienteSchema,
  GuardarVisitaSchema,
  MarcarPendienteSchema,
  NuevoAsientoSchema,
  ROLES_ARQUITECTURA,
  type Asiento,
  type DatosVisita,
  type Pendiente,
  type UsuarioSesion,
  type Visita,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import {
  anularAsiento,
  editarPendiente,
  editarVisita,
  marcarPendiente,
  nuevaVisita,
  nuevoAsiento,
  nuevoPendiente,
  ordenarPendientes,
  pendienteParaMostrar,
  type Contexto,
} from "../dominio/seguimiento.ts";
import type {
  ArchivosDeVisitas,
  DatosDeProyectos,
  GeneradorPdfLibroObra,
  RepositorioLibroObra,
  RepositorioPendientes,
  RepositorioVisitas,
} from "./puertos.ts";

export interface DependenciasSeguimiento {
  visitas: RepositorioVisitas;
  libro: RepositorioLibroObra;
  pendientes: RepositorioPendientes;
  archivos: ArchivosDeVisitas;
  proyectos: DatosDeProyectos;
  reloj: Reloj;
}

class BaseSeguimiento {
  constructor(protected readonly d: DependenciasSeguimiento) {}

  protected hoy() {
    return fechaEnArgentina(this.d.reloj.ahora());
  }

  protected contexto(usuario: UsuarioSesion): Contexto {
    const ahora = this.d.reloj.ahora();
    return { por: usuario.nombre, ahora: ahora.toISOString(), hoy: fechaEnArgentina(ahora) };
  }

  protected async exigirProyecto(id: number) {
    const p = await this.d.proyectos.datos(id);
    if (!p) throw noEncontrado("Ese proyecto no existe.");
    return p;
  }

  /** Las fotos se suben antes (POST /api/panel/archivos/obra): acá solo se confirma que estén. */
  protected async exigirFotos(v: DatosVisita) {
    for (const f of v.fotos) {
      if (!(await this.d.archivos.existe(f.archivo))) {
        throw new ErrorDeDominio(
          "No encontramos una de las fotos. Subila de nuevo.",
          "archivo_inexistente",
          422,
        );
      }
    }
  }

  protected async visita(id: number) {
    const v = await this.d.visitas.obtener(id);
    if (!v) throw noEncontrado("Esa visita no existe.");
    return v;
  }

  protected async pendiente(id: number) {
    const p = await this.d.pendientes.obtener(id);
    if (!p) throw noEncontrado("Ese pendiente no existe.");
    return p;
  }
}

// --- Visitas ---------------------------------------------------------------

export class VisitasDelProyecto extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<Visita[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    return this.d.visitas.listarDeProyecto(proyectoId);
  }
}

export class RegistrarVisita extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Visita> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(DatosVisitaSchema, entrada);
    await this.exigirProyecto(proyectoId);
    await this.exigirFotos(datos);
    const nueva = nuevaVisita(proyectoId, datos, this.contexto(usuario));
    return { ...nueva, id: await this.d.visitas.crear(nueva) };
  }
}

export class VerVisita extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<Visita> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return this.visita(id);
  }
}

export class GuardarVisita extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Visita> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, visita: datos } = validar(GuardarVisitaSchema, entrada);
    const v = await this.visita(id);
    if (v.revision !== revision) throw conflicto();
    await this.exigirFotos(datos);
    const nueva = editarVisita(v, datos, this.contexto(usuario));
    if (!(await this.d.visitas.guardar(revision, nueva))) throw conflicto();
    return nueva;
  }
}

export class BorrarVisita extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<void> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const actual = await this.visita(id);
    if (!(await this.d.visitas.borrar(id, actual.revision))) throw conflicto();
  }
}

// --- Libro de obra ---------------------------------------------------------

export class LibroDeObra extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<Asiento[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    return this.d.libro.listarDeProyecto(proyectoId);
  }
}

export class EmitirAsiento extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Asiento> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(NuevoAsientoSchema, entrada);
    await this.exigirProyecto(proyectoId);
    const nuevo = nuevoAsiento(proyectoId, datos, this.contexto(usuario));
    return { ...nuevo, ...(await this.d.libro.crear(nuevo)) };
  }
}

export class AnularAsiento extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Asiento> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { motivo } = validar(AnularAsientoSchema, entrada);
    const a = await this.d.libro.obtener(id);
    if (!a) throw noEncontrado("Ese asiento no existe.");
    const anulado = anularAsiento(a, motivo, this.contexto(usuario));
    if (!(await this.d.libro.anular(anulado))) throw conflicto();
    return anulado;
  }
}

export class PdfLibroDeObra extends BaseSeguimiento {
  constructor(
    d: DependenciasSeguimiento,
    private readonly pdf: GeneradorPdfLibroObra,
  ) {
    super(d);
  }

  async ejecutar(
    actor: UsuarioSesion | null,
    proyectoId: number,
  ): Promise<{ nombre: string; bytes: Buffer }> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const proyecto = await this.exigirProyecto(proyectoId);
    const asientos = await this.d.libro.listarDeProyecto(proyectoId);
    const bytes = await this.pdf.libro({ proyecto, asientos, hoy: this.hoy() });
    return { nombre: `libro-de-obra-proyecto-${proyectoId}.pdf`, bytes };
  }
}

// --- Pendientes ------------------------------------------------------------

export class PendientesDelProyecto extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<Pendiente[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    const hoy = this.hoy();
    const lista = await this.d.pendientes.listarDeProyecto(proyectoId);
    return ordenarPendientes(lista.map((p) => pendienteParaMostrar(p, hoy)));
  }
}

export class CrearPendiente extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Pendiente> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(DatosPendienteSchema, entrada);
    await this.exigirProyecto(proyectoId);
    const nuevo = nuevoPendiente(proyectoId, datos, this.contexto(usuario));
    const id = await this.d.pendientes.crear(nuevo);
    return pendienteParaMostrar({ ...nuevo, id }, this.hoy());
  }
}

export class GuardarPendiente extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Pendiente> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(GuardarPendienteSchema, entrada);
    const p = await this.pendiente(id);
    if (p.revision !== revision) throw conflicto();
    const nuevo = editarPendiente(p, datos);
    if (!(await this.d.pendientes.guardar(revision, nuevo))) throw conflicto();
    return pendienteParaMostrar(nuevo, this.hoy());
  }
}

export class MarcarPendiente extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Pendiente> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, hecho } = validar(MarcarPendienteSchema, entrada);
    const p = await this.pendiente(id);
    if (p.revision !== revision) throw conflicto();
    const nuevo = marcarPendiente(p, hecho, this.contexto(usuario));
    if (nuevo !== p && !(await this.d.pendientes.guardar(revision, nuevo))) throw conflicto();
    return pendienteParaMostrar(nuevo, this.hoy());
  }
}

export class BorrarPendiente extends BaseSeguimiento {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<void> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const actual = await this.pendiente(id);
    if (!(await this.d.pendientes.borrar(id, actual.revision))) throw conflicto();
  }
}
