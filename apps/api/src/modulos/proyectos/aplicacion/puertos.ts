import type { Cobro, Contacto, Etapa, EventoLineaDeTiempo, Hito, ProyectoEntrada } from "@asociados/shared";
import type { Agregado, ProyectoGuardado } from "../dominio/proyecto.ts";

export interface LectorProyectos {
  /** Para el listado: cada proyecto con sus etapas (alcanza para saber en qué etapa está). */
  listar(): Promise<{ proyecto: ProyectoGuardado; etapas: Etapa[] }[]>;
  obtener(id: number): Promise<Agregado | null>;
}

/**
 * Los cambios llevan la versión que se leyó: si no coincide con la guardada (otra persona guardó antes),
 * no se aplican y devuelven false. Cada cambio aplicado suma uno a la versión.
 */
export interface EditorProyectos extends LectorProyectos {
  crear(datos: ProyectoEntrada, etapas: Etapa[], creadoEl: string): Promise<number>;
  actualizar(id: number, version: number, datos: ProyectoEntrada): Promise<boolean>;
  guardarEtapa(id: number, version: number, etapa: Etapa): Promise<boolean>;
  agregarCobro(id: number, version: number, cobro: Omit<Cobro, "id">): Promise<boolean>;
  /** El cobro deja de contar pero queda guardado con quién y cuándo lo anuló. false si no existe o ya estaba anulado. */
  anularCobro(id: number, cobroId: number, por: string, cuando: string): Promise<boolean>;
}

export interface RepositorioHitos {
  /** Los de un proyecto, del más viejo al más nuevo. */
  listar(proyectoId: number): Promise<Hito[]>;
  agregar(proyectoId: number, hito: Omit<Hito, "id">): Promise<Hito>;
  borrar(proyectoId: number, hitoId: number): Promise<boolean>;
}

/** Puerto hacia el módulo de contactos. */
export interface DirectorioContactos {
  obtener(id: number): Promise<Contacto | null>;
  listar(): Promise<Contacto[]>;
}

/** Puerto hacia el módulo de loteos: un proyecto puede estar en un lote de un loteo del estudio. */
export interface ConsultaLotes {
  existeLote(propiedadId: number, loteId: string): Promise<boolean>;
}

/**
 * Una fuente de eventos para la línea de tiempo. Cada módulo que tenga algo que mostrar (trámites en el
 * Sprint 7, visitas de obra en el 8) agrega la suya en contenedor.ts, sin tocar este módulo.
 */
export interface FuenteLineaDeTiempo {
  eventos(proyecto: Agregado, hoy: string): Promise<EventoLineaDeTiempo[]>;
}
