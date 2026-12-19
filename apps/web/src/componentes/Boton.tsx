import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router";
import estilos from "./Boton.module.css";

/** `claro`: contorno blanco, para fondos bordó u oscuros. */
type Variante = "primario" | "secundario" | "fantasma" | "whatsapp" | "claro";
type Tamano = "normal" | "chico";

export interface PropsBoton {
  variante?: Variante;
  tamano?: Tamano;
  anchoCompleto?: boolean;
}

function clases({ variante = "primario", tamano = "normal", anchoCompleto }: PropsBoton, extra?: string) {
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
}: PropsBoton & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}

/** Mismo aspecto que Boton, para navegar (enlaces). */
export function BotonEnlace({
  variante,
  tamano,
  anchoCompleto,
  className,
  ...resto
}: PropsBoton & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}

/** Mismo aspecto que Boton, para navegar dentro del sitio sin recargar la página. */
export function BotonLink({ variante, tamano, anchoCompleto, className, ...resto }: PropsBoton & LinkProps) {
  return <Link className={clases({ variante, tamano, anchoCompleto }, className)} {...resto} />;
}
