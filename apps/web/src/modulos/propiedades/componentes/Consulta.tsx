import { linkWhatsApp, mensajeConsultaPropiedad, type Propiedad } from "@asociados/shared";
import { useState } from "react";
import { Boton, BotonEnlace } from "../../../componentes/Boton";
import { useConfiguracion } from "../../../datos/configuracion";
import { registrarConsulta } from "../../../datos/registroConsultas";
import estilos from "./Consulta.module.css";

/** Precio y llamado a consultar: WhatsApp con el mensaje armado y botón para compartir. */
export function Consulta({ propiedad, precio }: { propiedad: Propiedad; precio: string }) {
  const config = useConfiguracion();
  const [aviso, setAviso] = useState("");
  const whatsapp = linkWhatsApp(config?.whatsapp ?? "", mensajeConsultaPropiedad(propiedad));
  const cerrada = propiedad.estado === "vendido" || propiedad.estado === "alquilado";

  async function compartir() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: propiedad.titulo, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setAviso("Enlace copiado");
    } catch {
      // La persona canceló o el navegador no lo permite: no hay nada que avisar.
    }
  }

  return (
    <div className={estilos.consulta}>
      <p className={estilos.etiqueta}>Precio</p>
      <p className={estilos.precio}>{cerrada ? "—" : precio}</p>
      {whatsapp ? (
        <BotonEnlace
          variante="whatsapp"
          anchoCompleto
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => registrarConsulta({ origen: "ficha", propiedad_id: propiedad.id })}
        >
          {cerrada ? "Consultar por otras propiedades" : "Consultar por WhatsApp"}
        </BotonEnlace>
      ) : (
        <p className={estilos.nota}>Escribinos por Instagram o Facebook para consultar.</p>
      )}
      <Boton variante="secundario" anchoCompleto onClick={() => void compartir()}>
        Compartir
      </Boton>
      <p className={estilos.nota} role="status">
        {aviso}
      </p>
    </div>
  );
}
