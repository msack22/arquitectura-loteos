// Genera los loteos de ejemplo (apps/api/datos-ejemplo/loteos/*.geojson) partiendo manzanas reales en lotes.
// Las manzanas salen de scripts/manzanas-ejemplo.json: sus esquinas se tomaron sobre la vista aérea, así los lotes
// quedan alineados con las calles y sobre terreno vacío. Los lotes, precios y estados son ficticios.
// El loteo real se carga desde el plano del agrimensor (ver docs/MAPA-3D.md).
//
// Las calles de alrededor salen de scripts/calles-ejemplo.json (OpenStreetMap, ODbL): a cada loteo le tocan las
// que pasan cerca, para ubicarse en el plano 2D.
//
// Uso: node scripts/generar-lotes.mjs [--manzanas scripts/manzanas-ejemplo.json]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const { values } = parseArgs({
  options: { manzanas: { type: "string", default: resolve(RAIZ, "scripts/manzanas-ejemplo.json") } },
});
const { loteos } = JSON.parse(readFileSync(values.manzanas, "utf8"));
const osm = JSON.parse(readFileSync(resolve(RAIZ, "scripts/calles-ejemplo.json"), "utf8"));
const MARGEN_CALLES_M = 200; // calles hasta esta distancia de las manzanas

const M_POR_GRADO_LAT = 110_950; // a la latitud de Gualeguaychú
const M_POR_GRADO_LON = 93_400;
const ANCHO_MINIMO_DOBLE_FILA = 45; // manzanas más angostas llevan una sola fila de lotes
const ALTURA_TERRENO_M = 45; // altura del terreno sobre el elipsoide en la zona

// Estados variados para ver los tres colores en el mapa (D disponible, R reservado, V vendido).
const ESTADOS = "DDVDDRDDDVDRDDDVDDRDV";
const ESTADO = { D: "disponible", R: "reservado", V: "vendido" };

const mezclar = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// u recorre de oeste a este y v de norte a sur; interpolación bilineal entre las cuatro esquinas.
const punto = ([no, ne, se, so], u, v) => mezclar(mezclar(no, ne, u), mezclar(so, se, u), v);
const distancia = (a, b) => Math.hypot((a[0] - b[0]) * M_POR_GRADO_LAT, (a[1] - b[1]) * M_POR_GRADO_LON);
const superficie = (puntos) => {
  let s = 0;
  puntos.forEach((a, i) => {
    const b = puntos[(i + 1) % puntos.length];
    s += a[1] * M_POR_GRADO_LON * b[0] * M_POR_GRADO_LAT - b[1] * M_POR_GRADO_LON * a[0] * M_POR_GRADO_LAT;
  });
  return Math.round(Math.abs(s / 2));
};
const redondear = (n) => Math.round(n * 1e7) / 1e7;

/** Calles con algún tramo dentro del recuadro de las manzanas agrandado en MARGEN_CALLES_M. */
function callesCercanas(manzanas) {
  const esquinas = manzanas.flatMap((m) => m.esquinas);
  const dLat = MARGEN_CALLES_M / M_POR_GRADO_LAT;
  const dLon = MARGEN_CALLES_M / M_POR_GRADO_LON;
  const sur = Math.min(...esquinas.map((e) => e[0])) - dLat;
  const norte = Math.max(...esquinas.map((e) => e[0])) + dLat;
  const oeste = Math.min(...esquinas.map((e) => e[1])) - dLon;
  const este = Math.max(...esquinas.map((e) => e[1])) + dLon;
  const tocaRecuadro = ([lon1, lat1], [lon2, lat2]) =>
    Math.max(lon1, lon2) >= oeste &&
    Math.min(lon1, lon2) <= este &&
    Math.max(lat1, lat2) >= sur &&
    Math.min(lat1, lat2) <= norte;
  return osm.calles.filter((c) => c.puntos.some((p, i) => i > 0 && tocaRecuadro(c.puntos[i - 1], p)));
}

function generar({ nombre, usd_m2, vendidos = [], manzanas, panoramas }) {
  const features = [];
  manzanas.forEach(({ esquinas, frente_m }, indice) => {
    const [no, ne, se, so] = esquinas;
    const largo = (distancia(no, so) + distancia(ne, se)) / 2;
    const ancho = (distancia(no, ne) + distancia(so, se)) / 2;
    const filas = ancho >= ANCHO_MINIMO_DOBLE_FILA ? 2 : 1;
    const porFila = Math.max(2, Math.round(largo / frente_m));
    let numero = 0;
    for (let fila = 0; fila < filas; fila++) {
      for (let i = 0; i < porFila; i++) {
        const [u0, u1, v0, v1] = [fila / filas, (fila + 1) / filas, i / porFila, (i + 1) / porFila];
        const puntos = [
          punto(esquinas, u0, v0),
          punto(esquinas, u1, v0),
          punto(esquinas, u1, v1),
          punto(esquinas, u0, v1),
        ];
        numero++;
        const id = `M${indice + 1}-L${String(numero).padStart(2, "0")}`;
        const m2 = superficie(puntos);
        const esquina = i === 0 || i === porFila - 1;
        features.push({
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[...puntos, puntos[0]].map(([lat, lon]) => [redondear(lon), redondear(lat)])],
          },
          properties: {
            id,
            manzana: String(indice + 1),
            lote: numero,
            superficie_m2: m2,
            precio_usd: Math.round((m2 * usd_m2 * (esquina ? 1.1 : 1)) / 500) * 500,
            // Los lotes con una casa ya construida en la vista aérea figuran vendidos.
            estado: vendidos.includes(id) ? "vendido" : ESTADO[ESTADOS[features.length % ESTADOS.length]],
          },
        });
      }
    }
  });
  return {
    type: "FeatureCollection",
    loteo: {
      nombre,
      localidad: "Gualeguaychú, Entre Ríos",
      altura_referencia_m: ALTURA_TERRENO_M,
      // Fotos 360° de ejemplo (CC0, ver apps/web/public/panoramas/CREDITOS.md)
      ...(panoramas ? { panoramas } : {}),
      calles: callesCercanas(manzanas),
      credito_calles: osm.credito,
    },
    features,
  };
}

for (const datos of loteos) {
  const destino = resolve(RAIZ, datos.salida);
  const loteo = generar(datos);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, JSON.stringify(loteo, null, 1) + "\n");
  const precios = loteo.features.map((f) => f.properties.precio_usd);
  console.log(
    `${loteo.features.length} lotes escritos en ${datos.salida} (desde US$ ${Math.min(...precios)})`,
  );
}
