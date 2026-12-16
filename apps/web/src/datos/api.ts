import { CABECERA_CSRF } from "@asociados/shared";

/** Error de la API con el código y el mensaje que manda el servidor (pensado para mostrarse tal cual). */
export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorApi";
  }
}

const MENSAJE_GENERICO = "No pudimos conectar con el servidor. Probá de nuevo en un rato.";

async function aError(respuesta: Response): Promise<ErrorApi> {
  try {
    const cuerpo = (await respuesta.json()) as { error?: unknown; mensaje?: unknown };
    if (typeof cuerpo.mensaje === "string" && typeof cuerpo.error === "string") {
      return new ErrorApi(respuesta.status, cuerpo.error, cuerpo.mensaje);
    }
  } catch {
    /* sin cuerpo JSON */
  }
  return new ErrorApi(respuesta.status, "http", MENSAJE_GENERICO);
}

interface Esquema<T> {
  parse: (d: unknown) => T;
}

/** GET de JSON validado con Zod: lo que llega del servidor no se usa sin validar. */
export async function obtenerJson<T>(url: string, esquema: Esquema<T>, signal?: AbortSignal): Promise<T> {
  const respuesta = await fetch(url, { signal, headers: { accept: "application/json" } });
  if (!respuesta.ok) throw await aError(respuesta);
  return esquema.parse(await respuesta.json());
}

/** Pedido del panel que cambia algo: lleva el token CSRF de la sesión. */
export async function enviar<T>(
  metodo: "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  csrf: string | undefined,
  cuerpo: unknown,
  esquema?: Esquema<T>,
): Promise<T> {
  const esArchivo = cuerpo instanceof FormData;
  const sinCuerpo = cuerpo === undefined;
  const respuesta = await fetch(url, {
    method: metodo,
    headers: {
      accept: "application/json",
      ...(esArchivo || sinCuerpo ? {} : { "content-type": "application/json" }),
      ...(csrf ? { [CABECERA_CSRF]: csrf } : {}),
    },
    body: sinCuerpo ? undefined : esArchivo ? cuerpo : JSON.stringify(cuerpo),
  });
  if (!respuesta.ok) throw await aError(respuesta);
  if (respuesta.status === 204 || !esquema) return undefined as T;
  return esquema.parse(await respuesta.json());
}

export const mensajeDeError = (e: unknown) => (e instanceof ErrorApi ? e.message : MENSAJE_GENERICO);
