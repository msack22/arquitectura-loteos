import { QueryClient } from "@tanstack/react-query";

export function crearClienteConsultas() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false } },
  });
}

/** GET de JSON validado con Zod: lo que llega del servidor no se usa sin validar. */
export async function obtenerJson<T>(
  url: string,
  esquema: { parse: (d: unknown) => T },
  signal?: AbortSignal,
) {
  const respuesta = await fetch(url, { signal, headers: { accept: "application/json" } });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status} en ${url}`);
  return esquema.parse(await respuesta.json());
}
