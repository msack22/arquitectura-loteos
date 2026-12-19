import type { Panorama } from "@asociados/shared";
import type { Viewer } from "@photo-sphere-viewer/core";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import estilos from "./VistaPanorama.module.css";

const TEXTOS = {
  zoom: "Acercar o alejar",
  zoomOut: "Alejar",
  zoomIn: "Acercar",
  moveUp: "Mirar arriba",
  moveDown: "Mirar abajo",
  moveLeft: "Mirar a la izquierda",
  moveRight: "Mirar a la derecha",
  description: "Descripción",
  download: "Descargar",
  fullscreen: "Pantalla completa",
  loading: "Cargando…",
  menu: "Menú",
  close: "Cerrar",
  twoFingers: "Usá dos dedos para mirar alrededor",
  ctrlZoom: "Usá Ctrl + rueda para acercar",
  loadError: "No pudimos cargar la foto 360",
};

interface Props {
  panoramas: readonly Panorama[];
  /** Id de la foto con la que abre. */
  inicial: string;
  onCerrar: () => void;
}

/**
 * Foto 360° a pantalla del mapa, con flechas para pasar a las otras fotos del loteo. Photo Sphere Viewer (y three.js)
 * se descargan recién al abrir la primera foto, en un archivo aparte del resto del sitio.
 */
export function VistaPanorama({ panoramas, inicial, onCerrar }: Props) {
  const [indice, setIndice] = useState(() =>
    Math.max(
      0,
      panoramas.findIndex((p) => p.id === inicial),
    ),
  );
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  const contenedor = useRef<HTMLDivElement>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const visor = useRef<Viewer | null>(null);
  const actual = panoramas[indice];
  const url = actual?.url;

  const alCerrar = useEffectEvent(() => onCerrar());

  useEffect(() => {
    cerrar.current?.focus();
    const alTeclado = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      alCerrar();
    };
    document.addEventListener("keydown", alTeclado, true);
    return () => document.removeEventListener("keydown", alTeclado, true);
  }, []);

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento || !url) return;
    let cancelado = false;
    setEstado("cargando");
    const mostrar = (v: Viewer) =>
      v.setPanorama(url).then(
        () => !cancelado && setEstado("listo"),
        () => !cancelado && setEstado("error"),
      );
    if (visor.current) {
      void mostrar(visor.current);
    } else {
      Promise.all([import("@photo-sphere-viewer/core"), import("@photo-sphere-viewer/core/index.css")])
        .then(([{ Viewer }]) => {
          if (cancelado) return;
          visor.current = new Viewer({
            container: elemento,
            navbar: ["zoom", "move", "fullscreen"],
            lang: TEXTOS,
            loadingTxt: "Cargando foto 360…",
            defaultZoomLvl: 20,
            mousewheelCtrlKey: false,
            touchmoveTwoFingers: false,
          });
          void mostrar(visor.current);
        })
        .catch(() => !cancelado && setEstado("error"));
    }
    return () => {
      cancelado = true;
    };
  }, [url]);

  useEffect(
    () => () => {
      visor.current?.destroy();
      visor.current = null;
    },
    [],
  );

  if (!actual) return null;
  const varias = panoramas.length > 1;
  const pasar = (paso: number) => setIndice((i) => (i + paso + panoramas.length) % panoramas.length);

  return (
    <div className={estilos.capa} role="dialog" aria-modal="true" aria-labelledby="panorama-titulo">
      <div ref={contenedor} className={estilos.visor} />
      <div className={estilos.barra}>
        <div>
          <p className={estilos.antetitulo}>Foto 360°{varias && ` · ${indice + 1} de ${panoramas.length}`}</p>
          <h2 id="panorama-titulo" className={estilos.titulo}>
            {actual.titulo}
          </h2>
        </div>
        <div className={estilos.botones}>
          {varias && (
            <>
              <button type="button" onClick={() => pasar(-1)} aria-label="Foto 360 anterior">
                ‹
              </button>
              <button type="button" onClick={() => pasar(1)} aria-label="Foto 360 siguiente">
                ›
              </button>
            </>
          )}
          <button ref={cerrar} type="button" onClick={onCerrar}>
            Volver al mapa
          </button>
        </div>
      </div>
      {estado === "error" && (
        <p className={estilos.error} role="alert">
          No pudimos cargar esta foto 360. Probá de nuevo en un rato.
        </p>
      )}
      <p className={estilos.ayuda} aria-live="polite">
        {estado === "listo" ? "Arrastrá para mirar alrededor." : ""}
      </p>
    </div>
  );
}
