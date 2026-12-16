import { ImagenMarca } from "./ImagenMarca";
import estilos from "./TarjetaPropiedad.module.css";

interface Props {
  titulo: string;
  ubicacion: string;
  operacion: string;
  precio: string;
  href: string;
  foto: string;
}

export function TarjetaPropiedad({ titulo, ubicacion, operacion, precio, href, foto }: Props) {
  return (
    <article className={estilos.tarjeta}>
      <div className={estilos.foto}>
        <ImagenMarca archivo={foto} alt="" className={estilos.imagen} />
        <span className={estilos.operacion}>{operacion}</span>
      </div>
      <div className={estilos.cuerpo}>
        <h3 className={estilos.titulo}>
          <a href={href} className={estilos.enlace}>
            {titulo}
          </a>
        </h3>
        <p className={estilos.ubicacion}>{ubicacion}</p>
        <div className={estilos.pie}>
          <strong className={estilos.precio}>{precio}</strong>
          <span className={estilos.ver} aria-hidden="true">
            Ver ficha
          </span>
        </div>
      </div>
    </article>
  );
}

interface PropsCategoria {
  rotulo: string;
  texto: string;
  href: string;
  foto: string;
}

export function TarjetaCategoria({ rotulo, texto, href, foto }: PropsCategoria) {
  return (
    <a href={href} className={`${estilos.tarjeta} ${estilos.categoria}`}>
      <ImagenMarca archivo={foto} alt="" className={estilos.imagenCategoria} />
      <span className={estilos.cuerpo}>
        <span className={estilos.rotulo}>{rotulo}</span>
        <span className={estilos.textoCategoria}>{texto}</span>
      </span>
    </a>
  );
}
