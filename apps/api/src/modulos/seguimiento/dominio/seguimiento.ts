import type {
  Asiento,
  DatosPendiente,
  DatosVisita,
  NuevoAsiento,
  Pendiente,
  Visita,
} from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";

/** Quién hace el cambio y cuándo. `hoy` es la fecha en Argentina. */
export interface Contexto {
  por: string;
  ahora: string;
  hoy: string;
}

const invalido = (mensaje: string, codigo = "seguimiento_invalido") =>
  new ErrorDeDominio(mensaje, codigo, 422);

// ---------------------------------------------------------------------------
// Visitas

export type VisitaGuardada = Visita;

function exigirFechaPasada(fecha: string, hoy: string, que: string) {
  if (fecha > hoy) throw invalido(`La fecha ${que} no puede ser futura.`);
}

export function nuevaVisita(proyectoId: number, d: DatosVisita, c: Contexto): Omit<VisitaGuardada, "id"> {
  exigirFechaPasada(d.fecha, c.hoy, "de la visita");
  return { proyecto_id: proyectoId, revision: 1, ...d, cargada_por: c.por, cargada_el: c.ahora };
}

export function editarVisita(v: VisitaGuardada, d: DatosVisita, c: Contexto): VisitaGuardada {
  exigirFechaPasada(d.fecha, c.hoy, "de la visita");
  return { ...v, ...d, revision: v.revision + 1 };
}

// ---------------------------------------------------------------------------
// Libro de obra

/** El número lo asigna el repositorio al guardar (correlativo por proyecto y tipo). */
export type AsientoGuardado = Asiento;
export type AsientoSinNumero = Omit<AsientoGuardado, "id" | "numero">;

export function nuevoAsiento(proyectoId: number, d: NuevoAsiento, c: Contexto): AsientoSinNumero {
  exigirFechaPasada(d.fecha, c.hoy, "del asiento");
  return { proyecto_id: proyectoId, ...d, emitido_por: c.por, emitido_el: c.ahora, anulacion: null };
}

export function anularAsiento(a: AsientoGuardado, motivo: string, c: Contexto): AsientoGuardado {
  if (a.anulacion) throw invalido("Ese asiento ya está anulado.", "ya_anulado");
  return { ...a, anulacion: { por: c.por, el: c.ahora, motivo } };
}

// ---------------------------------------------------------------------------
// Pendientes

export type PendienteGuardado = Omit<Pendiente, "atrasado">;

export function nuevoPendiente(
  proyectoId: number,
  d: DatosPendiente,
  c: Contexto,
): Omit<PendienteGuardado, "id"> {
  return { proyecto_id: proyectoId, revision: 1, ...d, hecho: null, creado_por: c.por, creado_el: c.ahora };
}

export function editarPendiente(p: PendienteGuardado, d: DatosPendiente): PendienteGuardado {
  return { ...p, ...d, revision: p.revision + 1 };
}

export function marcarPendiente(p: PendienteGuardado, hecho: boolean, c: Contexto): PendienteGuardado {
  if (hecho === (p.hecho !== null)) return p;
  return { ...p, revision: p.revision + 1, hecho: hecho ? { el: c.hoy, por: c.por } : null };
}

export const pendienteParaMostrar = (p: PendienteGuardado, hoy: string): Pendiente => ({
  ...p,
  atrasado: p.hecho === null && p.vence_el !== null && p.vence_el < hoy,
});

/** Abiertos primero (los que vencen antes, arriba; sin fecha al final), después los hechos. */
export function ordenarPendientes(lista: Pendiente[]): Pendiente[] {
  const clave = (p: Pendiente) => [p.hecho ? 1 : 0, p.vence_el ?? "9999-12-31", p.id] as const;
  return [...lista].sort((a, b) => {
    const [x, y] = [clave(a), clave(b)];
    return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2];
  });
}
