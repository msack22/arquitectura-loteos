import { useCallback, useEffect, useState } from "react";

export type Tema = "claro" | "oscuro";
const CLAVE = "asociados.tema-panel";

function leer(): Tema {
  try {
    return localStorage.getItem(CLAVE) === "oscuro" ? "oscuro" : "claro";
  } catch {
    return "claro";
  }
}

/** Tema del panel interno. Claro por defecto; la elección se recuerda en este navegador. */
export function useTema() {
  const [tema, setTema] = useState<Tema>(leer);

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE, tema);
    } catch {
      /* sin almacenamiento: el tema dura hasta recargar */
    }
  }, [tema]);

  const alternar = useCallback(() => setTema((t) => (t === "claro" ? "oscuro" : "claro")), []);
  return { tema, alternar };
}
