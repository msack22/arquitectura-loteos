import { Link } from "react-router";
import { Foto } from "./Foto";
import { ImagenMarca } from "./ImagenMarca";
import estilos from "./TarjetaPropiedad.module.css";

export interface PropsTarjetaPropiedad {
  titulo: string;
  ubicacion: string;
  /** Rótulo sobre la foto: "Venta", "Alquiler", "Loteo". */
  operacion: string;
  /** Solo si no está disponible: "Reservado", "Vendido"… */
  estado?: string;
  precio: string;
  href: string;
  foto?: { url: string; alt: string };
  /** Datos cortos: "3 dorm.", "168 m²"… */
  datos?: readonly string[];
}

export function TarjetaPropiedad({
  titulo,
  ubicacion,
  operacion,
  estado,
  precio,
  href,
  foto,
  datos = [],
}: PropsTarjetaPropiedad) {
  return (
    <article className={estilos.tarjeta}>
      <div className={estilos.foto}>
        {foto ? (
          <Foto src={foto.url} alt="" className={estilos.imagen} />
        ) : (
          <div className={`${estilos.imagen} ${estilos.sinFoto}`} />
        )}
        <span className={estilos.operacion}>{operacion}</span>
        {estado && <span className={estilos.estado}>{estado}</span>}
      </div>
      <div className={estilos.cuerpo}>
        <h3 className={estilos.titulo}>
          <Link to={href} className={estilos.enlace}>
            {titulo}
          </Link>
        </h3>
        <p className={estilos.ubicacion}>{ubicacion}</p>
        {datos.length > 0 && (
          <ul className={estilos.datos} aria-label="Características">
            {datos.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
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
    <Link to={href} className={`${estilos.tarjeta} ${estilos.categoria}`}>
      <ImagenMarca archivo={foto} alt="" className={estilos.imagenCategoria} />
      <span className={estilos.cuerpo}>
        <span className={estilos.rotulo}>{rotulo}</span>
        <span className={estilos.textoCategoria}>{texto}</span>
      </span>
    </Link>
  );
}
