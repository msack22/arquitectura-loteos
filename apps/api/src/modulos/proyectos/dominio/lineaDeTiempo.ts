import {
  ETIQUETA_ETAPA,
  ETIQUETA_MEDIO_COBRO,
  type EventoLineaDeTiempo,
  type Hito,
  textoDinero,
} from "@asociados/shared";
import { fechaEnArgentina } from "../../../compartido/reloj.ts";
import { estaAtrasada, type Agregado } from "./proyecto.ts";

const evento = (
  e: Pick<EventoLineaDeTiempo, "fecha" | "tipo" | "titulo"> & Partial<EventoLineaDeTiempo>,
): EventoLineaDeTiempo => ({ detalle: null, futuro: false, atrasado: false, hito_id: null, ...e });

/** Proyecto cargado en el panel, inicio y fin de cada etapa, fines previstos todavía abiertos y cobros. */
export function eventosDelProyecto(a: Agregado, hoy: string): EventoLineaDeTiempo[] {
  const lista = [
    evento({
      // El día en Argentina (de noche, en UTC ya es mañana).
      fecha: fechaEnArgentina(new Date(a.proyecto.creado_el)),
      tipo: "proyecto_creado",
      titulo: "Proyecto cargado en el panel",
    }),
  ];
  for (const e of a.etapas) {
    const nombre = ETIQUETA_ETAPA[e.clave];
    if (e.inicio_el)
      lista.push(evento({ fecha: e.inicio_el, tipo: "etapa_iniciada", titulo: `Empieza: ${nombre}` }));
    if (e.fin_el)
      lista.push(evento({ fecha: e.fin_el, tipo: "etapa_terminada", titulo: `Termina: ${nombre}` }));
    if (e.estado !== "terminada" && e.fin_previsto_el) {
      const atrasado = estaAtrasada(e, hoy);
      lista.push(
        evento({
          fecha: e.fin_previsto_el,
          tipo: "etapa_prevista",
          titulo: `${atrasado ? "Atrasada" : "Fin previsto"}: ${nombre}`,
          futuro: e.fin_previsto_el > hoy,
          atrasado,
        }),
      );
    }
  }
  for (const c of a.cobros) {
    lista.push(
      evento({
        fecha: c.fecha,
        tipo: "cobro",
        titulo: `Cobro de honorarios: ${textoDinero(c)}`,
        detalle: [ETIQUETA_ETAPA[c.etapa], ETIQUETA_MEDIO_COBRO[c.medio], c.nota].filter(Boolean).join(" · "),
      }),
    );
  }
  return lista;
}

export const eventosDeHitos = (hitos: readonly Hito[], hoy: string): EventoLineaDeTiempo[] =>
  hitos.map((h) =>
    evento({
      fecha: h.fecha,
      tipo: "hito",
      titulo: h.titulo,
      detalle: h.detalle,
      futuro: h.fecha > hoy,
      hito_id: h.id,
    }),
  );

const ORDEN_TIPO: Record<EventoLineaDeTiempo["tipo"], number> = {
  proyecto_creado: 0,
  etapa_terminada: 1,
  etapa_iniciada: 2,
  hito: 3,
  cobro: 4,
  presupuesto: 5,
  certificado: 5,
  tramite: 5,
  plano: 5,
  visita: 5,
  libro_obra: 5,
  pendiente: 5,
  etapa_prevista: 6,
};

/** Orden cronológico; el mismo día, primero lo que cierra y después lo que abre. */
export const ordenarEventos = (eventos: EventoLineaDeTiempo[]) =>
  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo]);
