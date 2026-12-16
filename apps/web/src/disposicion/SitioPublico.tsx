import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { Encabezado } from "../componentes/Encabezado";
import { PiePagina } from "../componentes/PiePagina";

export function SitioPublico() {
  const { pathname, search } = useLocation();
  // Al cambiar de página (o de página de resultados), arrancar desde arriba.
  const pagina = new URLSearchParams(search).get("pagina");
  useEffect(() => {
    window.scrollTo(0, 0); // sin devolver nada: en Chrome scrollTo devuelve una promesa, no una función de limpieza
  }, [pathname, pagina]);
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
