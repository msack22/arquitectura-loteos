// Valida un GeoJSON de lotes antes de publicarlo. Uso: npm run validar-lotes [-- ruta/al/archivo.geojson]
import { readFileSync } from "node:fs";
import { contarPorEstado, LoteoGeoJSONSchema } from "../packages/shared/src/index.ts";

const ruta = process.argv[2] ?? "apps/api/datos-ejemplo/loteos/1.geojson";
const resultado = LoteoGeoJSONSchema.safeParse(JSON.parse(readFileSync(ruta, "utf8")));
if (!resultado.success) {
  console.error(`${ruta} tiene errores:`);
  for (const i of resultado.error.issues) console.error(`  - ${i.path.join(".") || "(raíz)"}: ${i.message}`);
  process.exit(1);
}
const { loteo, features } = resultado.data;
console.log(
  `${ruta}: válido. ${loteo.nombre}, ${features.length} lotes`,
  contarPorEstado(features.map((f) => f.properties)),
);
