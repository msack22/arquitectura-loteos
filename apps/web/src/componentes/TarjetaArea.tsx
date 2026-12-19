import { Link } from "react-router";
import { ImagenMarca } from "./ImagenMarca";
import estilos from "./TarjetaArea.module.css";

interface Props {
  /** "01 — Inmobiliaria" */
  categoria: string;
  titulo: string;
  /** "Venta · Alquiler" */
  detalle?: string;
  href: string;
  foto: string;
  /** Tarjeta grande del portfolio: título más grande, sin flecha. */
  grande?: boolean;
}

/** Foto a sangre con el texto abajo a la izquierda sobre un velo oscuro. Toda la tarjeta es un enlace. */
export function TarjetaArea({ categoria, titulo, detalle, href, foto, grande }: Props) {
  return (
    <Link to={href} className={grande ? `${estilos.tarjeta} ${estilos.grande}` : estilos.tarjeta}>
      <ImagenMarca archivo={foto} alt="" className={estilos.foto} />
      <span className={estilos.texto}>
        <span className={estilos.categoria}>{categoria}</span>
        <span className={estilos.titulo}>{titulo}</span>
        {detalle && (
          <span className={estilos.detalle}>
            {detalle} <span aria-hidden="true">↗</span>
          </span>
        )}
      </span>
    </Link>
  );
}
