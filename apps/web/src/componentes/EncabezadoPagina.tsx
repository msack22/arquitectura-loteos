import type { ReactNode } from "react";
import { ImagenMarca } from "./ImagenMarca";
import estilos from "./EncabezadoPagina.module.css";

interface Props {
  titulo: string;
  antetitulo?: string;
  bajada?: ReactNode;
  /** Foto de fondo de /marca, como el encabezado de las secciones del sitio actual. */
  foto?: string;
}

export function EncabezadoPagina({ titulo, antetitulo, bajada, foto }: Props) {
  return (
    <section className={estilos.encabezado}>
      {foto && <ImagenMarca archivo={foto} alt="" className={estilos.foto} prioridad />}
      <div className={estilos.velo} />
      <div className={`contenedor ${estilos.contenido}`}>
        {antetitulo && <p className={estilos.antetitulo}>{antetitulo}</p>}
        <h1 className={estilos.titulo}>{titulo}</h1>
        {bajada && <p className={estilos.bajada}>{bajada}</p>}
      </div>
    </section>
  );
}
