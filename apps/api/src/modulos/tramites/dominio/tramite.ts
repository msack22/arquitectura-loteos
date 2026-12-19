import {
  ETIQUETA_ESTADO_TRAMITE,
  sumarDias,
  TRANSICIONES_TRAMITE,
  type CambioEstadoTramite,
  type EstadoTramite,
  type GuardarTramite,
  type Moneda,
  type PasoTramite,
  type PlantillaTramite,
  type Requisito,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio } from "../../../compartido/errores.ts";

export interface TramiteGuardado {
  id: number;
  proyecto_id: number;
  plantilla_id: number | null;
  revision: number;
  municipio: string;
  nombre: string;
  ente: string;
  descripcion: string | null;
  vigencia_dias: number | null;
  estado: EstadoTramite;
  expediente: string | null;
  presentado_el: string | null;
  vence_el: string | null;
  resuelto_el: string | null;
  tasa: { moneda: Moneda; monto: number } | null;
  tasa_pagada_el: string | null;
  requisitos: Requisito[];
  documentos: string[];
  historial: PasoTramite[];
  nota: string | null;
  creado_por: string;
  creado_el: string;
}

/** Por municipio (con acentos) y, dentro de cada uno, en el orden en que se cargaron. */
export const ordenPlantillas = (a: PlantillaTramite, b: PlantillaTramite) =>
  a.municipio.localeCompare(b.municipio, "es") || a.id - b.id;

const invalido = (mensaje: string, codigo = "tramite_invalido") => new ErrorDeDominio(mensaje, codigo, 422);

interface Alta {
  proyectoId: number;
  por: string;
  ahora: string;
}

/** Copia la plantilla: si después se edita, este trámite no cambia. */
export function tramiteDesdePlantilla(p: PlantillaTramite, a: Alta): Omit<TramiteGuardado, "id"> {
  if (!p.activa) throw invalido("Esa plantilla está desactivada.", "plantilla_inactiva");
  return base(a, {
    plantilla_id: p.id,
    municipio: p.municipio,
    nombre: p.nombre,
    ente: p.ente,
    descripcion: p.descripcion,
    vigencia_dias: p.vigencia_dias,
    requisitos: p.requisitos.map((texto) => ({ texto, listo: false })),
  });
}

/** Un trámite que no está en las plantillas. */
export function tramiteAMano(
  d: { municipio: string; nombre: string; ente: string },
  a: Alta,
): Omit<TramiteGuardado, "id"> {
  return base(a, { plantilla_id: null, ...d, descripcion: null, vigencia_dias: null, requisitos: [] });
}

function base(
  a: Alta,
  d: Pick<
    TramiteGuardado,
    "plantilla_id" | "municipio" | "nombre" | "ente" | "descripcion" | "vigencia_dias" | "requisitos"
  >,
): Omit<TramiteGuardado, "id"> {
  return {
    proyecto_id: a.proyectoId,
    revision: 1,
    ...d,
    estado: "pendiente",
    expediente: null,
    presentado_el: null,
    vence_el: null,
    resuelto_el: null,
    tasa: null,
    tasa_pagada_el: null,
    documentos: [],
    historial: [],
    nota: null,
    creado_por: a.por,
    creado_el: a.ahora,
  };
}

/** Los datos que se completan a mano: expediente, vencimiento, tasa, requisitos, documentos y nota. */
export function editarTramite(
  t: TramiteGuardado,
  d: Omit<GuardarTramite, "revision">,
  hoy: string,
): TramiteGuardado {
  if (d.tasa_pagada_el && !d.tasa) throw invalido("Para marcar la tasa como pagada, cargá su monto.");
  if (d.tasa_pagada_el && d.tasa_pagada_el > hoy)
    throw invalido("La tasa no puede estar pagada en el futuro.");
  const textos = d.requisitos.map((r) => r.texto.toLowerCase());
  if (new Set(textos).size !== textos.length) throw invalido("Hay requisitos repetidos.");
  return {
    ...t,
    revision: t.revision + 1,
    expediente: d.expediente,
    vence_el: d.vence_el,
    tasa: d.tasa,
    tasa_pagada_el: d.tasa_pagada_el,
    requisitos: d.requisitos,
    documentos: [...new Set(d.documentos)],
    nota: d.nota,
  };
}

/**
 * Cambia el estado y lo anota en el historial. Al presentarlo, si la plantilla tiene vigencia y todavía no hay
 * vencimiento, lo propone (fecha + vigencia). Al deshacer un cierre, se borra la fecha de resolución.
 */
export function cambiarEstadoTramite(
  t: TramiteGuardado,
  c: Omit<CambioEstadoTramite, "revision">,
  ctx: { hoy: string; por: string },
): TramiteGuardado {
  if (!TRANSICIONES_TRAMITE[t.estado].includes(c.estado)) {
    throw conflicto(
      `Un trámite ${ETIQUETA_ESTADO_TRAMITE[t.estado].toLowerCase()} no puede pasar a ` +
        `${ETIQUETA_ESTADO_TRAMITE[c.estado].toLowerCase()}.`,
    );
  }
  if (c.fecha > ctx.hoy) throw invalido("La fecha no puede ser futura.");
  const anterior = t.historial.at(-1);
  if (anterior && c.fecha < anterior.fecha) {
    throw invalido("La fecha no puede ser anterior al último cambio del trámite.");
  }
  const cierra = c.estado === "aprobado" || c.estado === "rechazado" || c.estado === "no_corresponde";
  const presentado_el =
    c.estado === "pendiente"
      ? null
      : c.estado === "presentado"
        ? (t.presentado_el ?? c.fecha)
        : t.presentado_el;
  const vence_el =
    c.estado === "presentado" && !t.vence_el && t.vigencia_dias
      ? sumarDias(c.fecha, t.vigencia_dias)
      : t.vence_el;
  return {
    ...t,
    revision: t.revision + 1,
    estado: c.estado,
    presentado_el,
    vence_el,
    resuelto_el: cierra ? c.fecha : null,
    historial: [...t.historial, { estado: c.estado, fecha: c.fecha, por: ctx.por, nota: c.nota }],
  };
}

/** Solo se borra uno cargado por error: nunca presentado. Los demás quedan como historia del proyecto. */
export function exigirBorrable(t: TramiteGuardado) {
  if (t.historial.length > 0) {
    throw conflicto("Ese trámite ya tuvo movimientos: marcalo como «No corresponde» en vez de borrarlo.");
  }
}
