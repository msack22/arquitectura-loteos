import { linkWhatsApp } from "@asociados/shared";
import type { ReactNode } from "react";
import { REDES } from "../datos/contacto";
import { useConfiguracion } from "../datos/configuracion";
import { registrarConsulta } from "../datos/registroConsultas";
import { BotonEnlace, type PropsBoton } from "./Boton";

interface Props extends PropsBoton {
  /** Mensaje que llega armado al WhatsApp del estudio. */
  mensaje?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Botón para contactar al estudio: abre WhatsApp con el mensaje armado. Si todavía no hay número
 * configurado, lleva al Instagram del estudio. Siempre en otra pestaña y sin darle acceso a esta.
 */
export function EnlaceContacto({ mensaje = "Hola, quiero hacer una consulta.", children, ...resto }: Props) {
  const config = useConfiguracion();
  const whatsapp = linkWhatsApp(config?.whatsapp ?? "", mensaje);
  return (
    <BotonEnlace
      {...resto}
      href={whatsapp || REDES[0].url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={whatsapp ? () => registrarConsulta({ origen: "general" }) : undefined}
    >
      {children}
    </BotonEnlace>
  );
}
