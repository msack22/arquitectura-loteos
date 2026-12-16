import { linkWhatsApp } from "@asociados/shared";
import { useConfiguracion } from "../datos/configuracion";
import { registrarConsulta } from "../datos/registroConsultas";
import { BotonEnlace } from "./Boton";

/** Botón de WhatsApp del estudio con un mensaje armado. Sin número configurado, no se muestra. */
export function ContactoWhatsApp({
  mensaje,
  texto = "Escribinos por WhatsApp",
}: {
  mensaje: string;
  texto?: string;
}) {
  const config = useConfiguracion();
  const href = linkWhatsApp(config?.whatsapp ?? "", mensaje);
  if (!href) return null;
  return (
    <BotonEnlace
      variante="whatsapp"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrarConsulta({ origen: "general" })}
    >
      {texto}
    </BotonEnlace>
  );
}
