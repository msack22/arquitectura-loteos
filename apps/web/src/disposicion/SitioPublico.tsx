import { Outlet, useLocation } from "react-router";
import { Encabezado } from "../componentes/Encabezado";
import { PiePagina } from "../componentes/PiePagina";

export function SitioPublico() {
  const { pathname } = useLocation();
  return (
    <>
      <a href="#contenido" className="solo-lectores">
        Saltar al contenido
      </a>
      <Encabezado variante={pathname === "/" ? "foto" : "solido"} />
      <main id="contenido">
        <Outlet />
      </main>
      <PiePagina />
    </>
  );
}
