import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import estilos from "./Campo.module.css";

interface Envoltura {
  etiqueta: string;
  ayuda?: string;
  error?: string;
}

function Marco({ etiqueta, ayuda, error, id, children }: Envoltura & { id: string; children: ReactNode }) {
  return (
    <div className={estilos.campo}>
      <label htmlFor={id} className={estilos.etiqueta}>
        {etiqueta}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className={estilos.error} role="alert">
          {error}
        </p>
      ) : ayuda ? (
        <p id={`${id}-ayuda`} className={estilos.ayuda}>
          {ayuda}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, { error, ayuda }: Envoltura) {
  return error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;
}

export function CampoTexto({
  etiqueta,
  ayuda,
  error,
  id,
  ...resto
}: Envoltura & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const campoId = id ?? auto;
  return (
    <Marco etiqueta={etiqueta} ayuda={ayuda} error={error} id={campoId}>
      <input
        id={campoId}
        className={estilos.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(campoId, { etiqueta, ayuda, error })}
        {...resto}
      />
    </Marco>
  );
}

export function CampoSelect({
  etiqueta,
  ayuda,
  error,
  id,
  children,
  ...resto
}: Envoltura & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const campoId = id ?? auto;
  return (
    <Marco etiqueta={etiqueta} ayuda={ayuda} error={error} id={campoId}>
      <select
        id={campoId}
        className={estilos.control}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(campoId, { etiqueta, ayuda, error })}
        {...resto}
      >
        {children}
      </select>
    </Marco>
  );
}

export function CampoAreaTexto({
  etiqueta,
  ayuda,
  error,
  id,
  ...resto
}: Envoltura & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const campoId = id ?? auto;
  return (
    <Marco etiqueta={etiqueta} ayuda={ayuda} error={error} id={campoId}>
      <textarea
        id={campoId}
        className={`${estilos.control} ${estilos.area}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(campoId, { etiqueta, ayuda, error })}
        {...resto}
      />
    </Marco>
  );
}

/** Casilla de verificación con su texto al lado. */
export function Casilla({
  etiqueta,
  ...resto
}: { etiqueta: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={estilos.casilla}>
      <input type="checkbox" {...resto} />
      {etiqueta}
    </label>
  );
}
