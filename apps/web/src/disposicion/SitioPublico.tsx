import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { Asistente } from "../componentes/Asistente";
import { Encabezado } from "../componentes/Encabezado";
import { EnlaceContacto } from "../componentes/EnlaceContacto";
import { PiePagina } from "../componentes/PiePagina";
import estilos from "./SitioPublico.module.css";

export function SitioPublico() {
  const { pathname, search, hash, key } = useLocation();
  // Al cambiar de página (o de página de resultados), arrancar desde arriba. Con #seccion, bajar hasta ella:
  // `key` cambia en cada clic, así el mismo enlace vuelve a llevar a la sección aunque ya se haya bajado.
  const pagina = new URLSearchParams(search).get("pagina");
  const seccion = idDeAncla(hash);
  const clicEnSeccion = seccion ? key : "";
  useEffect(() => {
    const destino = seccion ? document.getElementById(seccion) : null;
    if (destino) destino.scrollIntoView?.();
    else window.scrollTo(0, 0); // sin devolver nada: en Chrome scrollTo devuelve una promesa
  }, [pathname, pagina, seccion, clicEnSeccion]);
  return (
    <div className={`sitio ${estilos.sitio}`}>
      <a href="#contenido" className="solo-lectores">
        Saltar al contenido
      </a>
      <Encabezado />
      <main id="contenido">
        <Outlet />
      </main>
      <PiePagina />
      <Asistente />
      <EnlaceContacto className={estilos.contactoMovil}>Contactar al estudio</EnlaceContacto>
    </div>
  );
}

function idDeAncla(hash: string): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return ""; // "#%E0" y similares: no es una sección
  }
}
