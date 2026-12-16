import { useState } from "react";
import estilos from "./ImagenMarca.module.css";

interface Props {
  /** Nombre del archivo en /marca (se baja con `npm run marca`). */
  archivo: string;
  alt: string;
  className?: string;
}

/** Foto o logo del sitio actual. Si todavía no se descargó, muestra un fondo neutro en su lugar. */
export function ImagenMarca({ archivo, alt, className }: Props) {
  const [falla, setFalla] = useState(false);
  if (falla) {
    return (
      <div
        className={`${estilos.reemplazo} ${className ?? ""}`}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
      />
    );
  }
  return (
    <img
      src={`/marca/${archivo}`}
      alt={alt}
      className={`${estilos.imagen} ${className ?? ""}`}
      loading="lazy"
      onError={() => setFalla(true)}
    />
  );
}
