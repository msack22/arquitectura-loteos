import type { LoteGeoJSON } from "@asociados/shared";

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

/**
 * Proyecta los lotes a un plano SVG (equirectangular corregida por latitud: a la escala de un loteo
 * la deformación es despreciable). El norte queda arriba.
 */
export function proyectarAPlano(lotes: readonly LoteGeoJSON[], ancho = 1000, margen = 16) {
  const e = extension(lotes);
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
  return { ancho, alto, poligonos, tamanoTexto };
}
