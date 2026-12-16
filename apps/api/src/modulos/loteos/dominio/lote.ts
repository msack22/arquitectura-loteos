import type {
  CambioLote,
  DatosLoteo,
  EstadoLote,
  LoteGeoJSON,
  LotePanel,
  RegistroHistorial,
} from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import { sumarDias } from "../../../compartido/reloj.ts";

export type Anillos = LoteGeoJSON["geometry"]["coordinates"];

/** Un lote como se guarda: datos del panel más su polígono. */
export interface LoteGuardado extends LotePanel {
  anillos: Anillos;
}

export interface Loteo {
  datos: DatosLoteo;
  lotes: LoteGuardado[];
}

export const DIAS_MAXIMOS_RESERVA = 180;
/** Un lote que entra "reservado" desde el archivo (carga inicial) queda reservado por este plazo. */
export const DIAS_RESERVA_IMPORTADA = 30;

type Campo = RegistroHistorial["campo"];
export type Diferencia = { campo: Campo; antes: string | null; despues: string | null };

const texto = (v: string | number | null) => (v === null ? null : String(v));

/** Una reserva vencida cuenta como disponible: no hace falta un proceso que la libere a la medianoche. */
export function estadoVigente<T extends LotePanel>(lote: T, hoy: string): T {
  if (lote.estado === "reservado" && lote.reserva_vence_el !== null && lote.reserva_vence_el < hoy) {
    return { ...lote, estado: "disponible", reserva_vence_el: null };
  }
  return lote;
}

/**
 * Máquina de estados del lote:
 *   disponible ⇄ reservado → vendido;  disponible → vendido;  vendido → disponible (solo administración, anula la venta).
 * Reservar exige un vencimiento entre hoy y 180 días; cualquier otro estado borra el vencimiento.
 */
const TRANSICIONES: Record<EstadoLote, readonly EstadoLote[]> = {
  disponible: ["reservado", "vendido"],
  reservado: ["disponible", "vendido"],
  vendido: ["disponible"],
};

export function aplicarCambio(
  guardado: LoteGuardado,
  cambio: CambioLote,
  contexto: { hoy: string; esAdmin: boolean },
): { lote: LoteGuardado; diferencias: Diferencia[] } {
  const actual = estadoVigente(guardado, contexto.hoy);
  const estado = cambio.estado ?? actual.estado;

  if (estado !== actual.estado) {
    if (!TRANSICIONES[actual.estado].includes(estado)) {
      throw new ErrorDeDominio(
        `Un lote ${actual.estado} no puede pasar a ${estado}. Primero pasalo a disponible.`,
        "transicion_invalida",
      );
    }
    if (actual.estado === "vendido" && !contexto.esAdmin) {
      throw new ErrorDeDominio("Solo administración puede anular una venta.", "sin_permiso", 403);
    }
  }

  let vence: string | null = null;
  if (estado === "reservado") {
    vence = cambio.reserva_vence_el ?? actual.reserva_vence_el;
    if (!vence) throw new ErrorDeDominio("Indicá hasta qué día vale la reserva.", "falta_vencimiento");
    if (vence < contexto.hoy || vence > sumarDias(contexto.hoy, DIAS_MAXIMOS_RESERVA)) {
      throw new ErrorDeDominio(
        `El vencimiento tiene que estar entre hoy y ${DIAS_MAXIMOS_RESERVA} días.`,
        "vencimiento_invalido",
      );
    }
  } else if (cambio.reserva_vence_el) {
    throw new ErrorDeDominio("Solo un lote reservado tiene vencimiento.", "vencimiento_sin_reserva");
  }

  const lote: LoteGuardado = {
    ...actual,
    estado,
    reserva_vence_el: vence,
    precio_usd: cambio.precio_usd ?? actual.precio_usd,
  };
  const diferencias: Diferencia[] = [];
  // Si la reserva había vencido sola, también queda en el historial.
  for (const campo of ["estado", "reserva_vence_el", "precio_usd"] as const) {
    const antes = texto(guardado[campo]);
    const despues = texto(lote[campo]);
    if (antes !== despues) diferencias.push({ campo, antes, despues });
  }
  return { lote, diferencias };
}

/**
 * Al importar un plano nuevo (QGIS) se actualiza la geometría y la numeración; estado, precio y reserva se
 * manejan desde el panel y se conservan. Un lote que ya no está en el archivo se borra solo si está disponible.
 */
export function planificarImportacion(
  existentes: readonly LoteGuardado[],
  nuevos: readonly LoteGeoJSON[],
  hoy: string,
) {
  const porId = new Map(existentes.map((l) => [l.id, l]));
  const idsNuevos = new Set(nuevos.map((f) => f.properties.id));

  const bloqueados = existentes.filter((l) => !idsNuevos.has(l.id) && l.estado !== "disponible");
  if (bloqueados.length) {
    const lista = bloqueados
      .slice(0, 5)
      .map((l) => `${l.id} (${l.estado})`)
      .join(", ");
    throw new ErrorDeDominio(
      `El archivo no trae lotes que están reservados o vendidos: ${lista}. Revisá el plano o liberalos primero.`,
      "lotes_comprometidos",
      409,
    );
  }

  const guardar: LoteGuardado[] = nuevos.map(({ properties: p, geometry }) => {
    const previo = porId.get(p.id);
    return {
      ...p,
      anillos: geometry.coordinates,
      estado: previo?.estado ?? p.estado,
      precio_usd: previo?.precio_usd ?? p.precio_usd,
      reserva_vence_el: previo?.reserva_vence_el ?? null,
    };
  });
  for (const l of guardar) {
    if (l.estado === "reservado" && !l.reserva_vence_el) {
      l.reserva_vence_el = sumarDias(hoy, DIAS_RESERVA_IMPORTADA);
    }
  }

  const borrar = existentes.filter((l) => !idsNuevos.has(l.id)).map((l) => l.id);
  return {
    guardar,
    borrar,
    resultado: {
      nuevos: guardar.filter((l) => !porId.has(l.id)).length,
      actualizados: guardar.filter((l) => porId.has(l.id)).length,
      borrados: borrar.length,
    },
  };
}
