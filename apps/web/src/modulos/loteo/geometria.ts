import type { Calle, LoteGeoJSON } from "@asociados/shared";

export type Posicion = readonly [number, number];

/** Anillo exterior sin el punto de cierre repetido. */
export function anilloAbierto(lote: LoteGeoJSON): Posicion[] {
  const anillo = lote.geometry.coordinates[0] ?? [];
  return anillo.slice(0, -1);
}

/** Promedio de los vértices: alcanza para lotes rectangulares o casi. */
export function centroide(lote: LoteGeoJSON): Posicion {
  const puntos = anilloAbierto(lote);
  const suma = puntos.reduce<[number, number]>((s, [lon, lat]) => [s[0] + lon, s[1] + lat], [0, 0]);
  return [suma[0] / puntos.length, suma[1] / puntos.length];
}

export interface Extension {
  oeste: number;
  sur: number;
  este: number;
  norte: number;
}

export function extension(lotes: readonly LoteGeoJSON[]): Extension {
  const e: Extension = { oeste: Infinity, sur: Infinity, este: -Infinity, norte: -Infinity };
  for (const l of lotes)
    for (const [lon, lat] of anilloAbierto(l)) {
      e.oeste = Math.min(e.oeste, lon);
      e.este = Math.max(e.este, lon);
      e.sur = Math.min(e.sur, lat);
      e.norte = Math.max(e.norte, lat);
    }
  return e;
}

const METROS_POR_GRADO = 111_320;

/** Radio (m) de un círculo que contiene a todos los lotes, medido desde el centro de la extensión. */
export function radioEnMetros(e: Extension): number {
  const latMedia = (e.sur + e.norte) / 2;
  const ancho = (e.este - e.oeste) * METROS_POR_GRADO * Math.cos((latMedia * Math.PI) / 180);
  const alto = (e.norte - e.sur) * METROS_POR_GRADO;
  return Math.hypot(ancho, alto) / 2;
}

export interface PoligonoPlano {
  id: string;
  puntos: string;
  centro: Posicion;
}

export interface TramoCalle {
  /** Atributo `d` de un path SVG. */
  d: string;
  /** Ancho de la calle en unidades del plano. */
  ancho: number;
  principal: boolean;
}
export interface RotuloCalle {
  texto: string;
  /** Camino que sigue el nombre, de izquierda a derecha para que nunca quede patas arriba. */
  d: string;
  tamano: number;
}

/** Alrededor de los lotes se muestra este tanto de barrio, para que se vean las calles que los rodean. */
export const ENTORNO_PLANO_M = 70;
const ANCHO_CALLE_M = { comun: 13, principal: 20 };

/** Recorta el segmento a-b al rectángulo [0, ancho] × [0, alto] (Liang-Barsky). null si queda afuera. */
export function recortarSegmento(a: Posicion, b: Posicion, ancho: number, alto: number) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  let t0 = 0;
  let t1 = 1;
  const limites: [number, number][] = [
    [-dx, a[0]],
    [dx, ancho - a[0]],
    [-dy, a[1]],
    [dy, alto - a[1]],
  ];
  for (const [p, q] of limites) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return null;
  }
  const en = (t: number): Posicion => [a[0] + dx * t, a[1] + dy * t];
  return { desde: en(t0), hasta: en(t1), cortaInicio: t0 > 0, cortaFin: t1 < 1 };
}

/** Parte la línea en los tramos que quedan dentro del rectángulo. */
function tramosVisibles(puntos: readonly Posicion[], ancho: number, alto: number): Posicion[][] {
  const tramos: Posicion[][] = [];
  let actual: Posicion[] = [];
  for (let i = 1; i < puntos.length; i++) {
    const r = recortarSegmento(puntos[i - 1]!, puntos[i]!, ancho, alto);
    if (!r) continue;
    if (actual.length === 0 || r.cortaInicio) {
      if (actual.length > 1) tramos.push(actual);
      actual = [r.desde];
    }
    actual.push(r.hasta);
    if (r.cortaFin) {
      tramos.push(actual);
      actual = [];
    }
  }
  if (actual.length > 1) tramos.push(actual);
  return tramos;
}

/**
 * Proyecta los lotes a un plano SVG (equirectangular corregida por latitud: a la escala de un loteo
 * la deformación es despreciable). El norte queda arriba. Si hay calles, se muestra además un poco del
 * entorno ({@link ENTORNO_PLANO_M}) con las calles recortadas al recuadro y sus nombres.
 */
export function proyectarAPlano(
  lotes: readonly LoteGeoJSON[],
  ancho = 1000,
  margen = 16,
  calles: readonly Calle[] = [],
) {
  const e = { ...extension(lotes) };
  if (calles.length > 0) {
    const dLat = ENTORNO_PLANO_M / METROS_POR_GRADO;
    const dLon = dLat / Math.cos((((e.sur + e.norte) / 2) * Math.PI) / 180);
    e.sur -= dLat;
    e.norte += dLat;
    e.oeste -= dLon;
    e.este += dLon;
  }
  const k = Math.cos((((e.sur + e.norte) / 2) * Math.PI) / 180);
  const anchoGeo = (e.este - e.oeste) * k;
  const altoGeo = e.norte - e.sur;
  const escala = (ancho - 2 * margen) / anchoGeo;
  const alto = altoGeo * escala + 2 * margen;
  const xy = ([lon, lat]: Posicion): Posicion => [
    margen + (lon - e.oeste) * k * escala,
    margen + (e.norte - lat) * escala,
  ];
  let ladoMinimo = Infinity;
  const poligonos: PoligonoPlano[] = lotes.map((l) => {
    const vertices = anilloAbierto(l).map(xy);
    const xs = vertices.map((v) => v[0]);
    const ys = vertices.map((v) => v[1]);
    ladoMinimo = Math.min(ladoMinimo, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return {
      id: l.properties.id,
      puntos: vertices.map((v) => v.map((n) => n.toFixed(1)).join(",")).join(" "),
      centro: xy(centroide(l)),
    };
  });
  // Los números de lote escalan con el lote más chico, para que entren en todos.
  const tamanoTexto = Math.max(6, ladoMinimo * 0.38);

  const porMetro = escala / METROS_POR_GRADO;
  const tramos: TramoCalle[] = [];
  const mejorTramo = new Map<string, { puntos: Posicion[]; largo: number }>();
  const aD = (t: readonly Posicion[]) =>
    t.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  for (const calle of calles) {
    const anchoCalle = ANCHO_CALLE_M[calle.tipo] * porMetro;
    for (const t of tramosVisibles(calle.puntos.map(xy), ancho, alto)) {
      tramos.push({
        d: aD(t),
        ancho: anchoCalle,
        principal: calle.tipo === "principal",
      });
      if (!calle.nombre) continue;
      let largo = 0;
      for (let i = 1; i < t.length; i++)
        largo += Math.hypot(t[i]![0] - t[i - 1]![0], t[i]![1] - t[i - 1]![1]);
      if (largo > (mejorTramo.get(calle.nombre)?.largo ?? 0))
        mejorTramo.set(calle.nombre, { puntos: t, largo });
    }
  }
  // Un nombre por calle, a lo largo de su tramo visible más largo, si entra. El tamaño va con el plano entero (no con el
  // ancho de la calle) para que se lea igual en un loteo grande; un halo blanco lo separa de lo que tenga abajo.
  const rotulos: RotuloCalle[] = [];
  const tamano = Math.max(ancho, alto) * 0.017;
  for (const [texto, { puntos, largo }] of mejorTramo) {
    if (texto.length * tamano * 0.62 > largo * 0.9) continue;
    const primero = puntos[0]!;
    const ultimo = puntos.at(-1)!;
    // De izquierda a derecha; si la calle es casi vertical, de abajo hacia arriba (se lee girando la cabeza a la izquierda).
    const alReves =
      Math.abs(ultimo[0] - primero[0]) > Math.abs(ultimo[1] - primero[1]) * 0.15
        ? ultimo[0] < primero[0]
        : ultimo[1] > primero[1];
    rotulos.push({ texto, d: aD(alReves ? [...puntos].reverse() : puntos), tamano });
  }
  return { ancho, alto, poligonos, tamanoTexto, tramos, rotulos };
}
