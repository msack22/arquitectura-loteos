import type { ReactNode } from "react";
import estilos from "./Tabla.module.css";

/** Tabla con el estilo del sistema. Se desplaza horizontalmente en pantallas chicas. */
export function Tabla({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className={estilos.marco} role="region" aria-label={titulo} tabIndex={0}>
      <table className={estilos.tabla}>
        <caption className="solo-lectores">{titulo}</caption>
        {children}
      </table>
    </div>
  );
}
