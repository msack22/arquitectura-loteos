import { useEffect, useRef } from "react";
import estilos from "./MapaUbicacion.module.css";

interface Props {
  lat: number;
  lon: number;
  titulo: string;
}

const RADIO_APROXIMADO_M = 150;

/**
 * Zona aproximada de la propiedad sobre OpenStreetMap (Leaflet). Muestra un círculo y no un punto exacto:
 * la dirección precisa se da por consulta. Leaflet y los mosaicos se cargan solo cuando el mapa
 * aparece en pantalla.
 */
export function MapaUbicacion({ lat, lon, titulo }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento || !("IntersectionObserver" in window)) return;
    let cancelado = false;
    let quitar: (() => void) | undefined;

    const observador = new IntersectionObserver(([entrada]) => {
      if (!entrada?.isIntersecting) return;
      observador.disconnect();
      void Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]).then(([{ default: L }]) => {
        if (cancelado) return;
        const mapa = L.map(elemento, { scrollWheelZoom: false }).setView([lat, lon], 15);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(mapa);
        L.circle([lat, lon], {
          radius: RADIO_APROXIMADO_M,
          color: "#b30d09",
          fillColor: "#b30d09",
          fillOpacity: 0.2,
        }).addTo(mapa);
        quitar = () => mapa.remove();
      });
    });
    observador.observe(elemento);
    return () => {
      cancelado = true;
      observador.disconnect();
      quitar?.();
    };
  }, [lat, lon]);

  return (
    <div className={estilos.bloque}>
      <div
        ref={contenedor}
        className={estilos.mapa}
        role="img"
        aria-label={`Mapa con la zona aproximada de ${titulo}`}
      />
      <p className={estilos.nota}>
        Ubicación aproximada.{" "}
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${lat},${lon}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir en Google Maps
        </a>
      </p>
    </div>
  );
}
