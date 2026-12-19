import {
  avisoDeVencimiento,
  CambioEstadoTramiteSchema,
  DIAS_AVISO_VENCIMIENTO,
  GuardarPlantillaTramiteSchema,
  GuardarTramiteSchema,
  NuevoTramiteSchema,
  PlantillaTramiteEntradaSchema,
  ROLES_ARQUITECTURA,
  sumarDias,
  type PlantillaTramite,
  type Tramite,
  type TramiteResumen,
  type UsuarioSesion,
} from "@asociados/shared";
import { conflicto, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import { PLANTILLAS_GUALEGUAYCHU } from "../dominio/plantillasIniciales.ts";
import {
  cambiarEstadoTramite,
  editarTramite,
  exigirBorrable,
  tramiteAMano,
  tramiteDesdePlantilla,
  type TramiteGuardado,
} from "../dominio/tramite.ts";
import type { DirectorioProyectos, RepositorioPlantillasTramite, RepositorioTramites } from "./puertos.ts";

export interface DependenciasTramites {
  plantillas: RepositorioPlantillasTramite;
  tramites: RepositorioTramites;
  proyectos: DirectorioProyectos;
  reloj: Reloj;
}

class BaseTramites {
  constructor(protected readonly d: DependenciasTramites) {}

  protected hoy() {
    return fechaEnArgentina(this.d.reloj.ahora());
  }

  protected async tramite(id: number): Promise<TramiteGuardado> {
    const t = await this.d.tramites.obtener(id);
    if (!t) throw noEncontrado("Ese trámite no existe.");
    return t;
  }

  protected async nombreProyecto(id: number): Promise<string> {
    const nombre = await this.d.proyectos.nombre(id);
    if (nombre === null) throw noEncontrado("Ese proyecto no existe.");
    return nombre;
  }

  protected resumen(t: TramiteGuardado, proyecto: string): TramiteResumen {
    return {
      id: t.id,
      proyecto: { id: t.proyecto_id, nombre: proyecto },
      municipio: t.municipio,
      nombre: t.nombre,
      ente: t.ente,
      estado: t.estado,
      expediente: t.expediente,
      vence_el: t.vence_el,
      aviso: avisoDeVencimiento(t.estado, t.vence_el, this.hoy()),
      requisitos_listos: t.requisitos.filter((r) => r.listo).length,
      requisitos_total: t.requisitos.length,
    };
  }

  protected detalle(t: TramiteGuardado, proyecto: string): Tramite {
    return {
      ...this.resumen(t, proyecto),
      plantilla_id: t.plantilla_id,
      descripcion: t.descripcion,
      vigencia_dias: t.vigencia_dias,
      presentado_el: t.presentado_el,
      resuelto_el: t.resuelto_el,
      tasa: t.tasa,
      tasa_pagada_el: t.tasa_pagada_el,
      requisitos: t.requisitos,
      documentos: t.documentos,
      nota: t.nota,
      historial: t.historial,
      revision: t.revision,
      creado_por: t.creado_por,
      creado_el: t.creado_el,
    };
  }
}

// --- Plantillas ------------------------------------------------------------

export class ListarPlantillasTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null): Promise<PlantillaTramite[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return this.d.plantillas.listar();
  }
}

export class CrearPlantillaTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, entrada: unknown): Promise<PlantillaTramite> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(PlantillaTramiteEntradaSchema, entrada);
    const id = await this.d.plantillas.crear(datos);
    return { ...datos, id, revision: 1 };
  }
}

export class GuardarPlantillaTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<PlantillaTramite> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(GuardarPlantillaTramiteSchema, entrada);
    if (!(await this.d.plantillas.obtener(id))) throw noEncontrado("Esa plantilla no existe.");
    if (!(await this.d.plantillas.guardar(id, revision, datos))) throw conflicto();
    return { ...datos, id, revision: revision + 1 };
  }
}

/** Las plantillas de Gualeguaychú como punto de partida. Solo si todavía no hay ninguna de ese municipio. */
export class CargarPlantillasIniciales extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null): Promise<PlantillaTramite[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const hay = (await this.d.plantillas.listar()).some((p) => p.municipio === "Gualeguaychú");
    if (hay) throw conflicto("Las plantillas de Gualeguaychú ya están cargadas.");
    for (const p of PLANTILLAS_GUALEGUAYCHU) await this.d.plantillas.crear(p);
    return this.d.plantillas.listar();
  }
}

// --- Trámites --------------------------------------------------------------

export class TramitesDelProyecto extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<TramiteResumen[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const nombre = await this.nombreProyecto(proyectoId);
    return (await this.d.tramites.listarDeProyecto(proyectoId)).map((t) => this.resumen(t, nombre));
  }
}

export class CrearTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number, entrada: unknown): Promise<Tramite> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(NuevoTramiteSchema, entrada);
    const nombre = await this.nombreProyecto(proyectoId);
    const alta = { proyectoId, por: usuario.nombre, ahora: this.d.reloj.ahora().toISOString() };
    let nuevo: Omit<TramiteGuardado, "id">;
    if ("plantilla_id" in datos) {
      const p = await this.d.plantillas.obtener(datos.plantilla_id);
      if (!p) throw noEncontrado("Esa plantilla no existe.");
      nuevo = tramiteDesdePlantilla(p, alta);
    } else {
      nuevo = tramiteAMano(datos, alta);
    }
    const id = await this.d.tramites.crear(nuevo);
    return this.detalle({ ...nuevo, id }, nombre);
  }
}

export class VerTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<Tramite> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const t = await this.tramite(id);
    return this.detalle(t, await this.nombreProyecto(t.proyecto_id));
  }
}

export class GuardarTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Tramite> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(GuardarTramiteSchema, entrada);
    const t = await this.tramite(id);
    if (t.revision !== revision) throw conflicto();
    const editado = editarTramite(t, datos, this.hoy());
    if (!(await this.d.tramites.guardar(revision, editado))) throw conflicto();
    return this.detalle(editado, await this.nombreProyecto(t.proyecto_id));
  }
}

export class CambiarEstadoTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Tramite> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...cambio } = validar(CambioEstadoTramiteSchema, entrada);
    const t = await this.tramite(id);
    if (t.revision !== revision) throw conflicto();
    const nuevo = cambiarEstadoTramite(t, cambio, { hoy: this.hoy(), por: usuario.nombre });
    if (!(await this.d.tramites.guardar(revision, nuevo))) throw conflicto();
    return this.detalle(nuevo, await this.nombreProyecto(t.proyecto_id));
  }
}

export class BorrarTramite extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<void> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const t = await this.tramite(id);
    exigirBorrable(t);
    if (!(await this.d.tramites.borrar(id, t.revision))) throw conflicto();
  }
}

/** Los avisos del panel: trámites abiertos vencidos o que vencen en los próximos días, el más urgente primero. */
export class VerVencimientos extends BaseTramites {
  async ejecutar(actor: UsuarioSesion | null): Promise<TramiteResumen[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const lista = await this.d.tramites.listarPorVencer(sumarDias(this.hoy(), DIAS_AVISO_VENCIMIENTO));
    const nombres = new Map<number, string>();
    for (const id of new Set(lista.map((t) => t.proyecto_id))) {
      nombres.set(id, (await this.d.proyectos.nombre(id)) ?? "—");
    }
    return lista
      .sort((a, b) => a.vence_el!.localeCompare(b.vence_el!) || a.id - b.id)
      .map((t) => this.resumen(t, nombres.get(t.proyecto_id)!));
  }
}
