import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { MarcaEstudio } from "./MarcaEstudio";
import estilos from "./Encabezado.module.css";

/** Secciones de la portada. Desde cualquier página llevan al inicio y bajan hasta la sección. */
export const SECCIONES = [
  { etiqueta: "Servicios", ruta: "/#servicios" },
  { etiqueta: "Propiedades", ruta: "/#propiedades" },
  { etiqueta: "Proyectos", ruta: "/#proyectos" },
  { etiqueta: "Nosotros", ruta: "/#nosotros" },
  { etiqueta: "Contacto", ruta: "/#contacto" },
] as const;

/** Páginas del sitio, con las mismas URLs que el sitio actual. */
export const PAGINAS = [
  { etiqueta: "Venta", ruta: "/venta" },
  { etiqueta: "Alquileres", ruta: "/alquileres" },
  { etiqueta: "Loteos", ruta: "/loteos" },
  { etiqueta: "Arquitectura e Ingeniería", ruta: "/arquitectura-e-ingenieria" },
  { etiqueta: "Quiénes somos", ruta: "/quienes-somos" },
] as const;

export function Encabezado() {
  const [abierto, setAbierto] = useState(false);
  const { pathname, hash } = useLocation();
  // Al navegar (también a una sección de la misma página) el menú del celular se cierra solo.
  const [ubicacion, setUbicacion] = useState(pathname + hash);
  if (ubicacion !== pathname + hash) {
    setUbicacion(pathname + hash);
    setAbierto(false);
  }
  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [abierto]);

  return (
    <>
      <div className={estilos.barra}>
        <div className={`contenedor ${estilos.barraFila}`}>
          <span>Arquitectura · Inmobiliaria · Desarrollos</span>
          <span>Estudios Asociados / Entre Ríos, Argentina</span>
        </div>
      </div>
      <header className={estilos.encabezado}>
        <div className={`contenedor ${estilos.fila}`}>
          <Link to="/" className={estilos.logo} aria-label="Estudios Asociados, ir al inicio">
            <MarcaEstudio />
          </Link>
          <nav
            id="navegacion-principal"
            aria-label="Principal"
            className={abierto ? `${estilos.nav} ${estilos.abierta}` : estilos.nav}
          >
            {SECCIONES.map((s) => (
              <Link key={s.ruta} to={s.ruta} className={estilos.enlace} onClick={() => setAbierto(false)}>
                {s.etiqueta}
              </Link>
            ))}
          </nav>
          <Link to="/#contacto" className={estilos.hablemos}>
            Hablemos
          </Link>
          <button
            type="button"
            className={estilos.menu}
            aria-expanded={abierto}
            aria-controls="navegacion-principal"
            onClick={() => setAbierto((a) => !a)}
          >
            <span className="solo-lectores">Menú</span>
            <span className={estilos.hamburguesa} aria-hidden="true" />
          </button>
        </div>
      </header>
    </>
  );
}
