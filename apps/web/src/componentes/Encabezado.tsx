import { useState } from "react";
import { NavLink } from "react-router";
import { ImagenMarca } from "./ImagenMarca";
import { RedesSociales } from "./RedesSociales";
import estilos from "./Encabezado.module.css";

export const SECCIONES = [
  { etiqueta: "Inicio", ruta: "/" },
  { etiqueta: "Venta", ruta: "/venta" },
  { etiqueta: "Alquileres", ruta: "/alquileres" },
  { etiqueta: "Loteos", ruta: "/loteos" },
  { etiqueta: "Arquitectura e Ingeniería", ruta: "/arquitectura-e-ingenieria" },
  { etiqueta: "Quiénes somos", ruta: "/quienes-somos" },
] as const;

/** `foto`: transparente sobre la portada, como el sitio actual. `solido`: fondo gris para el resto de las páginas. */
export function Encabezado({ variante = "solido" }: { variante?: "foto" | "solido" }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <header className={`${estilos.encabezado} ${estilos[variante]}`}>
      <div className={`contenedor ${estilos.fila}`}>
        <NavLink to="/" className={estilos.logo} aria-label="Asociados, ir al inicio">
          <ImagenMarca archivo="logo.svg" alt="" className={estilos.logoImagen} />
        </NavLink>
        <button
          type="button"
          className={estilos.menu}
          aria-expanded={abierto}
          aria-controls="navegacion-principal"
          onClick={() => setAbierto((a) => !a)}
        >
          Menú
        </button>
        <nav
          id="navegacion-principal"
          aria-label="Principal"
          className={abierto ? estilos.navAbierta : estilos.nav}
        >
          {SECCIONES.map((s) => (
            <NavLink
              key={s.ruta}
              to={s.ruta}
              end={s.ruta === "/"}
              className={({ isActive }) =>
                isActive ? `${estilos.enlace} ${estilos.activo}` : estilos.enlace
              }
            >
              {s.etiqueta}
            </NavLink>
          ))}
        </nav>
        <RedesSociales className={abierto ? estilos.redesAbiertas : estilos.redes} />
      </div>
    </header>
  );
}
