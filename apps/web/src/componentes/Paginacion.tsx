import { Link } from "react-router";
import estilos from "./Paginacion.module.css";

interface Props {
  pagina: number;
  paginas: number;
  /** URL de cada página (conserva los filtros). */
  href: (pagina: number) => string;
}

export function Paginacion({ pagina, paginas, href }: Props) {
  if (paginas <= 1) return null;
  return (
    <nav aria-label="Páginas de resultados" className={estilos.paginacion}>
      {pagina > 1 && (
        <Link to={href(pagina - 1)} className={estilos.enlace} rel="prev">
          Anterior
        </Link>
      )}
      {Array.from({ length: paginas }, (_, i) => i + 1).map((n) =>
        n === pagina ? (
          <span key={n} className={`${estilos.enlace} ${estilos.actual}`} aria-current="page">
            {n}
          </span>
        ) : (
          <Link key={n} to={href(n)} className={estilos.enlace} aria-label={`Página ${n}`}>
            {n}
          </Link>
        ),
      )}
      {pagina < paginas && (
        <Link to={href(pagina + 1)} className={estilos.enlace} rel="next">
          Siguiente
        </Link>
      )}
    </nav>
  );
}
