import type { ReactNode } from "react";
import estilos from "./AvisoPrueba.module.css";

/**
 * Franja de "versión de prueba" arriba de todo. Solo en las copias para revisar (build con
 * VITE_VERSION_DE_PRUEBA=1), que además llevan noindex para que Google no las tome por el sitio del estudio.
 * El resto de la página va en un contenedor posicionado: así el encabezado transparente del inicio (absoluto)
 * queda debajo de la franja. En la build real no hay franja ni contenedor.
 */
export function ConAvisoDePrueba({ children }: { children: ReactNode }) {
  if (import.meta.env.VITE_VERSION_DE_PRUEBA !== "1") return children;
  return (
    <>
      <p className={estilos.aviso} role="note">
        Versión de prueba para revisión: los datos son de ejemplo. El sitio oficial de Asociados es{" "}
        <a href="https://www.aasociados.com.ar/" rel="noopener">
          aasociados.com.ar
        </a>
        .
      </p>
      <div className={estilos.contenido}>{children}</div>
    </>
  );
}
