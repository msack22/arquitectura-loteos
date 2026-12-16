// Baja el logo y las fotos del sitio actual a apps/web/public/marca/.
// No se versionan (el repo es público y algunas fotos tienen derechos de autor).
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const BASE = "https://aasociados.com.ar/views/themes/asociados/assets/img/";
const ARCHIVOS = [
  "logo.svg",
  "iso-grey.svg",
  "demo-2.jpg",
  "demo-5.jpg",
  "loteos.jpg",
  "venta-2.jpg",
  "alquiler.jpg",
];
const TIPOS = { svg: "image/svg+xml", jpg: "image/jpeg" };
const MAX_BYTES = 3 * 1024 * 1024;
const destino = join(import.meta.dirname, "..", "apps", "web", "public", "marca");

await mkdir(destino, { recursive: true });
let errores = 0;
for (const nombre of ARCHIVOS) {
  try {
    const res = await fetch(BASE + nombre);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const esperado = TIPOS[nombre.split(".").pop()];
    const tipo = res.headers.get("content-type") ?? "";
    if (!tipo.startsWith(esperado)) throw new Error(`tipo inesperado: ${tipo}`);
    const datos = Buffer.from(await res.arrayBuffer());
    if (datos.length > MAX_BYTES) throw new Error("archivo demasiado grande");
    if (
      esperado === TIPOS.svg &&
      /<script|javascript:|foreignObject|\son\w+=/i.test(datos.toString("utf8"))
    ) {
      throw new Error("el SVG tiene código: se descarta");
    }
    await writeFile(join(destino, nombre), datos);
    console.log(`✓ ${nombre} (${Math.round(datos.length / 1024)} KB)`);
  } catch (e) {
    errores++;
    console.error(`✗ ${nombre}: ${e.message}`);
  }
}
process.exitCode = errores ? 1 : 0;
