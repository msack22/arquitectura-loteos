import type * as CesiumTipos from "cesium";

export type Cesium = typeof CesiumTipos;

/** Versión fijada. Para actualizar: cambiar acá y recalcular los hashes (ver docs/MAPA-3D.md). */
export const VERSION_CESIUM = "1.148.1";
const BASE = `https://cdn.jsdelivr.net/npm/cesium@${VERSION_CESIUM}/Build/Cesium/`;
// Subresource Integrity: si el CDN sirviera otro contenido, el navegador no lo ejecuta.
const SRI_JS = "sha384-NjnfFmgGsZtIySUfjWCAj8vyIDsmBcVTfQir26MMRe9pYb7nAJQbnclZdJ0QaMSp";
const SRI_CSS = "sha384-ghEeMdcWWzRv/BPeUcX835vcKDGrxvROXisl/Btpv3GeekBUXTSPVcFJpI1Tcrgp";

declare global {
  interface Window {
    Cesium?: Cesium;
    CESIUM_BASE_URL?: string;
  }
}

let promesa: Promise<Cesium> | null = null;

/** Descarga Cesium del CDN la primera vez que se pide; las siguientes reutilizan la misma carga. */
export function cargarCesium(): Promise<Cesium> {
  promesa ??= cargar().catch((error: unknown) => {
    promesa = null; // permite reintentar
    throw error;
  });
  return promesa;
}

async function cargar(): Promise<Cesium> {
  if (window.Cesium) return window.Cesium;
  window.CESIUM_BASE_URL = BASE; // workers y recursos de Cesium salen de la misma versión del CDN
  await Promise.all([
    agregar("link", { rel: "stylesheet", href: `${BASE}Widgets/widgets.css`, integrity: SRI_CSS }),
    agregar("script", { src: `${BASE}Cesium.js`, integrity: SRI_JS }),
  ]);
  if (!window.Cesium) throw new Error("Cesium no quedó disponible después de cargarse");
  return window.Cesium;
}

function agregar(etiqueta: "link" | "script", atributos: Record<string, string>): Promise<void> {
  return new Promise((resolver, rechazar) => {
    const el = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
    el.setAttribute("crossorigin", "anonymous");
    el.addEventListener("load", () => resolver());
    el.addEventListener("error", () => rechazar(new Error(`No se pudo cargar ${etiqueta} de Cesium`)));
    document.head.append(el);
  });
}
