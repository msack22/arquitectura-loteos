import { useRef, useState, type KeyboardEvent } from "react";
import { Foto } from "./Foto";
import estilos from "./Galeria.module.css";

interface Props {
  fotos: readonly { url: string; alt: string }[];
  /** Texto para lectores de pantalla cuando una foto no tiene descripción. */
  titulo: string;
}

/** Foto principal con miniaturas, flechas del teclado y vista a pantalla completa. */
export function Galeria({ fotos, titulo }: Props) {
  const [actual, setActual] = useState(0);
  const dialogo = useRef<HTMLDialogElement>(null);
  if (fotos.length === 0) return <div className={estilos.vacia}>Sin fotos por ahora</div>;

  const total = fotos.length;
  const ir = (i: number) => setActual((i + total) % total);
  const foto = fotos[actual] ?? fotos[0]!;
  const alt = (i: number) => fotos[i]?.alt || `${titulo}, foto ${i + 1} de ${total}`;

  function teclado(e: KeyboardEvent) {
    if (e.key === "ArrowRight") ir(actual + 1);
    else if (e.key === "ArrowLeft") ir(actual - 1);
    else return;
    e.preventDefault();
  }

  const flechas = total > 1 && (
    <>
      <button
        type="button"
        className={`${estilos.flecha} ${estilos.anterior}`}
        onClick={() => ir(actual - 1)}
        aria-label="Foto anterior"
      >
        ‹
      </button>
      <button
        type="button"
        className={`${estilos.flecha} ${estilos.siguiente}`}
        onClick={() => ir(actual + 1)}
        aria-label="Foto siguiente"
      >
        ›
      </button>
    </>
  );

  return (
    <section
      className={estilos.galeria}
      aria-roledescription="galería"
      aria-label={`Fotos de ${titulo}`}
      onKeyDown={teclado}
    >
      <div className={estilos.principal}>
        <button
          type="button"
          className={estilos.ampliar}
          onClick={() => dialogo.current?.showModal?.()}
          aria-label={`Ver en pantalla completa: ${alt(actual)}`}
        >
          <Foto src={foto.url} alt={alt(actual)} className={estilos.imagen} prioridad />
        </button>
        {flechas}
        <span className={estilos.contador} aria-live="polite">
          {actual + 1} / {total}
        </span>
      </div>

      {total > 1 && (
        <ul className={estilos.miniaturas} aria-label="Elegir foto">
          {fotos.map((f, i) => (
            <li key={`${f.url}-${i}`}>
              <button
                type="button"
                className={i === actual ? `${estilos.miniatura} ${estilos.activa}` : estilos.miniatura}
                onClick={() => ir(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === actual}
              >
                <Foto src={f.url} alt="" className={estilos.imagenMiniatura} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog ref={dialogo} className={estilos.dialogo} aria-label={`Fotos de ${titulo}`} onKeyDown={teclado}>
        <Foto src={foto.url} alt={alt(actual)} className={estilos.imagenCompleta} />
        {flechas}
        <form method="dialog">
          <button type="submit" className={estilos.cerrar} aria-label="Cerrar">
            ×
          </button>
        </form>
      </dialog>
    </section>
  );
}
