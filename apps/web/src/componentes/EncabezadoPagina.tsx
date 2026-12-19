import type { ReactNode } from "react";
import { ImagenMarca } from "./ImagenMarca";
import estilos from "./EncabezadoPagina.module.css";

interface Props {
  titulo: string;
  antetitulo?: string;
  bajada?: ReactNode;
  /** Foto de /marca para la columna derecha. Sin foto, el texto ocupa todo el ancho. */
  foto?: string;
}

/** Encabezado de las páginas interiores: el mismo lenguaje de la portada, más bajo. */
export function EncabezadoPagina({ titulo, antetitulo, bajada, foto }: Props) {
  return (
    <section className={foto ? `${estilos.encabezado} ${estilos.conFoto}` : estilos.encabezado}>
      <div className={estilos.texto}>
        {antetitulo && <p className={estilos.antetitulo}>{antetitulo}</p>}
        <h1 className={estilos.titulo}>{titulo}</h1>
        {bajada && <p className={estilos.bajada}>{bajada}</p>}
      </div>
      {foto && (
        <div className={estilos.foto}>
          <ImagenMarca archivo={foto} alt="" className={estilos.imagen} prioridad />
        </div>
      )}
    </section>
  );
}
