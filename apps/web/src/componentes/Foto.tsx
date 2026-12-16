import { useState } from "react";
import estilos from "./ImagenMarca.module.css";

interface Props {
  src: string;
  alt: string;
  className?: string;
  /** Imágenes de arriba de la página: cargan ya. El resto, cuando se acercan a la pantalla. */
  prioridad?: boolean;
}

/** Imagen que, si no carga, deja un fondo neutro del mismo tamaño en lugar de un ícono roto. */
export function Foto({ src, alt, className = "", prioridad = false }: Props) {
  const [falla, setFalla] = useState<string | null>(null);
  if (falla === src) {
    return (
      <div
        className={`${estilos.reemplazo} ${className}`}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={`${estilos.imagen} ${className}`}
      loading={prioridad ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFalla(src)}
    />
  );
}
