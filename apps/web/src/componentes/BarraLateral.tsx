import type { ReactNode } from "react";
import estilos from "./BarraLateral.module.css";

export interface GrupoNavegacion {
  titulo: string;
  enlaces: { etiqueta: string; href: string; activo?: boolean; contador?: number }[];
}

export function BarraLateral({ grupos, pie }: { grupos: GrupoNavegacion[]; pie?: ReactNode }) {
  return (
    <nav className={estilos.barra} aria-label="Panel">
      {grupos.map((g) => (
        <div key={g.titulo} className={estilos.grupo}>
          <p className={estilos.titulo}>{g.titulo}</p>
          <ul className={estilos.lista}>
            {g.enlaces.map((e) => (
              <li key={e.href}>
                <a
                  href={e.href}
                  className={e.activo ? `${estilos.enlace} ${estilos.activo}` : estilos.enlace}
                  aria-current={e.activo ? "page" : undefined}
                >
                  {e.etiqueta}
                  {e.contador ? <span className={estilos.contador}>{e.contador}</span> : null}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {pie ? <div className={estilos.pie}>{pie}</div> : null}
    </nav>
  );
}
