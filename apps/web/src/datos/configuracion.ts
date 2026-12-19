import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

/** Lo que el sitio lee de `public/config.js`. Todo es público: ese archivo lo ve cualquiera. */
const ConfigSchema = z.object({
  googleMapsKey: z.string().trim().max(200).catch(""),
  whatsapp: z.string().trim().max(30).catch(""),
  // Datos de contacto que muestra el pie. Opcionales: sin valor, no se muestran.
  email: z.string().trim().max(120).catch(""),
  telefono: z.string().trim().max(40).catch(""),
  direccion: z.string().trim().max(120).catch(""),
});
export type ConfigSitio = z.infer<typeof ConfigSchema>;

declare global {
  interface Window {
    ASOCIADOS_CONFIG?: unknown;
  }
}

const VACIA: ConfigSitio = { googleMapsKey: "", whatsapp: "", email: "", telefono: "", direccion: "" };
let promesa: Promise<ConfigSitio> | null = null;

/** Carga `config.js` una sola vez por visita. Si no existe, devuelve la configuración vacía. */
export function cargarConfiguracion(): Promise<ConfigSitio> {
  promesa ??= leer();
  return promesa;
}

async function leer(): Promise<ConfigSitio> {
  await inyectarConfigJs();
  const leida = ConfigSchema.safeParse(window.ASOCIADOS_CONFIG ?? {});
  const config = leida.success ? leida.data : { ...VACIA };
  // `?key=` solo en desarrollo: en producción quedaría en historiales, logs y en el Referer.
  if (import.meta.env.DEV) {
    const clave = new URLSearchParams(window.location.search).get("key");
    if (clave) config.googleMapsKey = clave.slice(0, 200);
  }
  return config;
}

async function inyectarConfigJs(): Promise<void> {
  // Primero se confirma que el archivo existe y es JavaScript: si falta, el servidor puede responder
  // con el index.html y el navegador fallaría al ejecutarlo.
  try {
    const respuesta = await fetch("/config.js", { method: "HEAD", cache: "no-store" });
    if (!respuesta.ok || !(respuesta.headers.get("content-type") ?? "").includes("javascript")) return;
  } catch {
    return;
  }
  await new Promise<void>((resolver) => {
    const script = document.createElement("script");
    script.src = "/config.js";
    script.onload = () => resolver();
    script.onerror = () => resolver();
    document.head.append(script);
  });
}

/** Solo para pruebas. */
export function reiniciarConfiguracion() {
  promesa = null;
}

/** Configuración del sitio (WhatsApp, clave del mapa 3D). null mientras carga. */
export function useConfiguracion(): ConfigSitio | null {
  return (
    useQuery({ queryKey: ["configuracion"], queryFn: cargarConfiguracion, staleTime: Infinity }).data ?? null
  );
}
