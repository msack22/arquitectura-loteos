// Genera apps/api/datos-ejemplo/loteos/1.geojson: 2 manzanas × 12 lotes de 20 × 40 m con una calle de 14 m en el medio.
// Datos ficticios para probar el mapa. El loteo real se carga desde el plano del agrimensor (ver docs/MAPA-3D.md).
//
// Uso: node scripts/generar-lotes.mjs [--lat=-33.0285] [--lon=-58.5755] [--nombre "Loteo de ejemplo"]
//        [--salida apps/api/datos-ejemplo/loteos/1.geojson]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    lat: { type: "string", default: "-33.0285" }, // afueras de Gualeguaychú (esquina sudoeste del loteo)
    lon: { type: "string", default: "-58.5755" },
    nombre: { type: "string", default: "Loteo de ejemplo" },
    salida: { type: "string" },
  },
});
const lat0 = Number(values.lat);
const lon0 = Number(values.lon);
if (!Number.isFinite(lat0) || !Number.isFinite(lon0) || Math.abs(lat0) > 90 || Math.abs(lon0) > 180) {
  throw new Error("Coordenadas inválidas");
}

const FRENTE = 20;
const FONDO = 40;
const CALLE = 14;
const LOTES_POR_FILA = 6;
const M_POR_GRADO_LAT = 111_320;
const mPorGradoLon = M_POR_GRADO_LAT * Math.cos((lat0 * Math.PI) / 180);
const redondear = (n) => Math.round(n * 1e7) / 1e7;
const punto = (x, y) => [redondear(lon0 + x / mPorGradoLon), redondear(lat0 + y / M_POR_GRADO_LAT)];

// Estados variados para ver los tres colores en el mapa.
const ESTADOS = "DDVRDDVDDRDD" + "DVDDRDDDVDDD";
const ESTADO = { D: "disponible", R: "reservado", V: "vendido" };

const features = [];
for (let manzana = 1; manzana <= 2; manzana++) {
  const y0 = (manzana - 1) * (2 * FONDO + CALLE); // la manzana 2 queda al norte, cruzando la calle
  for (let i = 0; i < 2 * LOTES_POR_FILA; i++) {
    const fila = Math.floor(i / LOTES_POR_FILA); // 0: fila sur, 1: fila norte
    const col = i % LOTES_POR_FILA;
    const x = col * FRENTE;
    const y = y0 + fila * FONDO;
    const numero = i + 1;
    const esquina = col === 0 || col === LOTES_POR_FILA - 1;
    features.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          [punto(x, y), punto(x + FRENTE, y), punto(x + FRENTE, y + FONDO), punto(x, y + FONDO), punto(x, y)],
        ],
      },
      properties: {
        id: `M${manzana}-L${String(numero).padStart(2, "0")}`,
        manzana: String(manzana),
        lote: numero,
        superficie_m2: FRENTE * FONDO,
        precio_usd: esquina ? 22_500 : 19_500,
        estado: ESTADO[ESTADOS[(manzana - 1) * 12 + i]],
      },
    });
  }
}

const loteo = {
  type: "FeatureCollection",
  loteo: { nombre: values.nombre, localidad: "Gualeguaychú, Entre Ríos", altura_referencia_m: 30 },
  features,
};
const destino = values.salida
  ? resolve(values.salida)
  : fileURLToPath(new URL("../apps/api/datos-ejemplo/loteos/1.geojson", import.meta.url));
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(loteo, null, 1) + "\n");
console.log(`${features.length} lotes escritos en ${destino}`);
