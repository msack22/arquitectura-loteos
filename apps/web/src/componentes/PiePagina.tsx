import { NavLink } from "react-router";
import { SECCIONES } from "./Encabezado";
import { ImagenMarca } from "./ImagenMarca";
import { RedesSociales } from "./RedesSociales";
import estilos from "./PiePagina.module.css";

export function PiePagina() {
  return (
    <footer className={estilos.pie}>
      <div className={`contenedor ${estilos.fila}`}>
        <ImagenMarca archivo="logo.svg" alt="Asociados" className={estilos.logo} />
        <nav aria-label="Secciones" className={estilos.nav}>
          {SECCIONES.slice(1).map((s) => (
            <NavLink key={s.ruta} to={s.ruta} className={estilos.enlace}>
              {s.etiqueta}
            </NavLink>
          ))}
        </nav>
        <RedesSociales />
        <p className={estilos.legal}>Gualeguaychú, Entre Ríos</p>
      </div>
    </footer>
  );
}
