import { randomUUID } from "node:crypto";
import {
  CambioEstadoVersionSchema,
  GuardarVersionSchema,
  NuevaVersionSchema,
  NuevoPresupuestoSchema,
  ROLES_ARQUITECTURA,
  type Comparacion,
  type Indices,
  type Presupuesto,
  type TipoCambio,
  type UsuarioSesion,
  type VersionDetalle,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import { factorDeActualizacion } from "../dominio/actualizaciones.ts";
import { compararVersiones } from "../dominio/comparacion.ts";
import { PLANTILLAS } from "../dominio/plantillas.ts";
import {
  cambiarEstado,
  conReferencias,
  copiarVersion,
  detalleVersion,
  exigirBorrador,
  resumenVersion,
  validarActualizacion,
  type PresupuestoGuardado,
  type VersionGuardada,
} from "../dominio/presupuesto.ts";
import type { ConsultaProyectos, GeneradorPdf, LectorIndices, RepositorioPresupuestos } from "./puertos.ts";

const nuevaRef = () => randomUUID().slice(0, 8);
const hoyDe = (reloj: Reloj) => fechaEnArgentina(reloj.ahora());

/** El último tipo de cambio cargado hasta esa fecha (inclusive). */
const tipoCambioAl = (indices: Indices, fecha: string): TipoCambio | null =>
  indices.tipos_cambio.filter((t) => t.fecha <= fecha).at(-1) ?? null;

/** Lo común a todos los casos de uso: cargar el presupuesto y la versión, y armar lo que se devuelve. */
class BasePresupuestos {
  constructor(
    protected readonly repo: RepositorioPresupuestos,
    protected readonly proyectos: ConsultaProyectos,
  ) {}

  protected async cargar(id: number): Promise<PresupuestoGuardado> {
    const p = await this.repo.obtener(id);
    if (!p) throw noEncontrado("Ese presupuesto no existe.");
    return p;
  }

  protected version(p: PresupuestoGuardado, numero: number): VersionGuardada {
    const v = p.versiones.find((x) => x.numero === numero);
    if (!v) throw noEncontrado("Esa versión no existe.");
    return v;
  }

  protected async proyecto(id: number) {
    const datos = await this.proyectos.datos(id);
    if (!datos) throw noEncontrado("Ese proyecto no existe.");
    return datos;
  }

  protected resumen(p: PresupuestoGuardado, proyecto: { id: number; nombre: string }): Presupuesto {
    return {
      id: p.id,
      proyecto: { id: proyecto.id, nombre: proyecto.nombre },
      titulo: p.titulo,
      creado_el: p.creado_el,
      versiones: [...p.versiones].reverse().map(resumenVersion),
    };
  }
}

export class ListarPresupuestos extends BasePresupuestos {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<Presupuesto[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const proyecto = await this.proyecto(proyectoId);
    const lista = await this.repo.listarDeProyecto(proyectoId);
    return lista.map((p) => this.resumen(p, proyecto));
  }
}

export class ObtenerPresupuesto extends BasePresupuestos {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<Presupuesto> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const p = await this.cargar(id);
    return this.resumen(p, await this.proyecto(p.proyecto_id));
  }
}

export class CrearPresupuesto extends BasePresupuestos {
  constructor(
    repo: RepositorioPresupuestos,
    proyectos: ConsultaProyectos,
    private readonly indices: LectorIndices,
    private readonly reloj: Reloj,
  ) {
    super(repo, proyectos);
  }

  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Presupuesto> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(NuevoPresupuestoSchema, entrada);
    const proyecto = await this.proyecto(proyectoId);
    const hoy = hoyDe(this.reloj);
    const ahora = this.reloj.ahora().toISOString();
    const version: VersionGuardada = {
      numero: 1,
      revision: 1,
      estado: "borrador",
      moneda: datos.moneda,
      fecha: hoy,
      tipo_cambio: tipoCambioAl(await this.indices.listar(), hoy),
      gastos_generales_pct: 0,
      iva_pct: 0,
      notas: null,
      rubros: conReferencias(structuredClone([...PLANTILLAS[datos.plantilla]]), nuevaRef),
      origen: null,
      creada_por: usuario.nombre,
      creada_el: ahora,
      enviada_el: null,
      respondida_el: null,
      estado_nota: null,
      estado_por: null,
    };
    const id = await this.repo.crear({
      proyecto_id: proyectoId,
      titulo: datos.titulo,
      creado_el: ahora,
      versiones: [version],
    });
    return this.resumen(await this.cargar(id), proyecto);
  }
}

export class VerVersion extends BasePresupuestos {
  async ejecutar(actor: UsuarioSesion | null, id: number, numero: number): Promise<VersionDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return detalleVersion(this.version(await this.cargar(id), numero));
  }
}

/** Guarda un borrador completo (rubros, ítems, moneda, tipo de cambio, porcentajes). */
export class GuardarVersion extends BasePresupuestos {
  async ejecutar(
    actor: UsuarioSesion | null,
    id: number,
    numero: number,
    entrada: unknown,
  ): Promise<VersionDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...contenido } = validar(GuardarVersionSchema, entrada);
    const v = this.version(await this.cargar(id), numero);
    exigirBorrador(v);
    if (v.revision !== revision) throw conflicto();
    const nueva: VersionGuardada = {
      ...v,
      ...contenido,
      revision: revision + 1,
      rubros: conReferencias(contenido.rubros, nuevaRef),
    };
    if (!(await this.repo.guardarVersion(id, revision, nueva))) throw conflicto();
    return detalleVersion(nueva);
  }
}

/** Versión nueva a partir de otra: se copia tal cual o con los precios actualizados (índice o porcentaje). */
export class CrearVersion extends BasePresupuestos {
  constructor(
    repo: RepositorioPresupuestos,
    proyectos: ConsultaProyectos,
    private readonly indices: LectorIndices,
    private readonly reloj: Reloj,
  ) {
    super(repo, proyectos);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<VersionDetalle> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { desde, actualizacion } = validar(NuevaVersionSchema, entrada);
    const p = await this.cargar(id);
    const base = this.version(p, desde);
    validarActualizacion(base.moneda, actualizacion);
    const indices = await this.indices.listar();
    const valores = new Map(indices.valores.map((x) => [`${x.serie}|${x.periodo}`, x.valor]));
    const factor = factorDeActualizacion(actualizacion, {
      valor: (serie, periodo) => valores.get(`${serie}|${periodo}`) ?? null,
    });
    const hoy = hoyDe(this.reloj);
    const nueva = copiarVersion(base, {
      numero: Math.max(...p.versiones.map((x) => x.numero)) + 1,
      actualizacion,
      factor,
      hoy,
      tipoCambio: actualizacion ? tipoCambioAl(indices, hoy) : null,
      por: usuario.nombre,
      creadaEl: this.reloj.ahora().toISOString(),
    });
    if (!(await this.repo.agregarVersion(id, nueva))) throw conflicto();
    return detalleVersion(nueva);
  }
}

export class CambiarEstadoVersion extends BasePresupuestos {
  constructor(
    repo: RepositorioPresupuestos,
    proyectos: ConsultaProyectos,
    private readonly reloj: Reloj,
  ) {
    super(repo, proyectos);
  }

  async ejecutar(
    actor: UsuarioSesion | null,
    id: number,
    numero: number,
    entrada: unknown,
  ): Promise<VersionDetalle> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...cambio } = validar(CambioEstadoVersionSchema, entrada);
    const v = this.version(await this.cargar(id), numero);
    if (v.revision !== revision) throw conflicto();
    const nueva = { ...cambiarEstado(v, cambio, hoyDe(this.reloj), usuario.nombre), revision: revision + 1 };
    if (!(await this.repo.guardarVersion(id, revision, nueva))) throw conflicto();
    return detalleVersion(nueva);
  }
}

export class CompararVersiones extends BasePresupuestos {
  async ejecutar(actor: UsuarioSesion | null, id: number, a: number, b: number): Promise<Comparacion> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    if (a === b) throw new ErrorDeDominio("Elegí dos versiones distintas.", "dato_invalido");
    const p = await this.cargar(id);
    return compararVersiones(this.version(p, a), this.version(p, b));
  }
}

/** El PDF para el cliente. El nombre del archivo no lleva datos del cliente. */
export class EmitirPdf extends BasePresupuestos {
  constructor(
    repo: RepositorioPresupuestos,
    proyectos: ConsultaProyectos,
    private readonly pdf: GeneradorPdf,
  ) {
    super(repo, proyectos);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number, numero: number) {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const p = await this.cargar(id);
    const v = this.version(p, numero);
    const proyecto = await this.proyecto(p.proyecto_id);
    const bytes = await this.pdf.presupuesto({
      proyecto,
      titulo: p.titulo,
      version: detalleVersion(v),
    });
    return { nombre: `presupuesto-${p.id}-v${v.numero}.pdf`, bytes };
  }
}
