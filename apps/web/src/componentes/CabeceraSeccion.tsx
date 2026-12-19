import type { ReactNode } from "react";
import estilos from "./CabeceraSeccion.module.css";

/** "01 / Estudios Asociados": rótulo bordó que numera las secciones de la portada. */
export function Rotulo({
  numero,
  children,
  claro,
}: {
  numero?: string;
  children: ReactNode;
  claro?: boolean;
}) {
  return (
    <p className={claro ? `${estilos.rotulo} ${estilos.claro}` : estilos.rotulo}>
      {numero && <span>{numero} / </span>}
      {children}
    </p>
  );
}

interface Props {
  id: string;
  numero: string;
  rotulo: string;
  titulo: string;
  bajada?: ReactNode;
}

/** Encabezado de sección: rótulo y título a la izquierda, texto breve a la derecha. */
export function CabeceraSeccion({ id, numero, rotulo, titulo, bajada }: Props) {
  return (
    <div className={estilos.cabecera}>
      <div>
        <Rotulo numero={numero}>{rotulo}</Rotulo>
        <h2 id={id} className={estilos.titulo}>
          {titulo}
        </h2>
      </div>
      {bajada && <p className={estilos.bajada}>{bajada}</p>}
    </div>
  );
}
