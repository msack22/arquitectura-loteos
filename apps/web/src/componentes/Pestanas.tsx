import { useRef, type KeyboardEvent } from "react";
import estilos from "./Pestanas.module.css";

export interface OpcionPestana<T extends string> {
  id: T;
  etiqueta: string;
}

interface Props<T extends string> {
  opciones: readonly OpcionPestana<T>[];
  valor: T;
  onCambiar: (id: T) => void;
  etiqueta: string;
}

/** Pestañas tipo píldora con navegación por teclado (flechas, Inicio, Fin). */
export function Pestanas<T extends string>({ opciones, valor, onCambiar, etiqueta }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function alTeclado(e: KeyboardEvent, indice: number) {
    const ultimo = opciones.length - 1;
    const destino =
      e.key === "ArrowRight"
        ? indice === ultimo
          ? 0
          : indice + 1
        : e.key === "ArrowLeft"
          ? indice === 0
            ? ultimo
            : indice - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? ultimo
              : null;
    if (destino === null) return;
    e.preventDefault();
    const opcion = opciones[destino];
    if (!opcion) return;
    onCambiar(opcion.id);
    refs.current[destino]?.focus();
  }

  return (
    <div role="tablist" aria-label={etiqueta} className={estilos.lista}>
      {opciones.map((o, i) => {
        const activa = o.id === valor;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={activa}
            tabIndex={activa ? 0 : -1}
            className={activa ? `${estilos.pestana} ${estilos.activa}` : estilos.pestana}
            onClick={() => onCambiar(o.id)}
            onKeyDown={(e) => alTeclado(e, i)}
          >
            {o.etiqueta}
          </button>
        );
      })}
    </div>
  );
}
