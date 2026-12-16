import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router";
import estilos from "./Boton.module.css";

type Variante = "primario" | "secundario" | "fantasma" | "whatsapp";
type Tamano = "normal" | "chico";

interface Comunes {
  variante?: Variante;
  tamano?: Tamano;
  anchoCompleto?: boolean;
}

function clases({ variante = "primario", tamano = "normal", anchoCompleto }: Comunes, extra?: string) {
  return [estilos.boton, estilos[variante], estilos[tamano], anchoCompleto && estilos.completo, extra]
    .filter(Boolean)
    .join(" ");
}

export function Boton({
  variante,
  tamano,
  anchoCompleto,
  className,
  type = "button",
  ...resto
}: Comunes & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}

/** Mismo aspecto que Boton, para navegar (enlaces). */
export function BotonEnlace({
  variante,
  tamano,
  anchoCompleto,
  className,
  ...resto
}: Comunes & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}

/** Mismo aspecto que Boton, para navegar dentro del sitio sin recargar la página. */
export function BotonLink({ variante, tamano, anchoCompleto, className, ...resto }: Comunes & LinkProps) {
  return <Link className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}
