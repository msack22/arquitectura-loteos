import { useEffect, useEffectEvent, useRef, useState } from "react";
import estilos from "./VideoEntrada.module.css";

const DURACION_FUNDIDO_MS = 700;

interface PropsIntro {
  src: string;
  /** El video terminó o la persona lo saltó: el mapa de abajo puede arrancar mientras el video se funde. */
  onSalir: () => void;
  /** El fundido terminó: ya se puede quitar el video. */
  onOculto: () => void;
}

/** Video de entrada encima del mapa (modo "video y después el mapa"). El mapa se prepara por detrás. */
export function IntroVideo({ src, onSalir, onOculto }: PropsIntro) {
  const [saliendo, setSaliendo] = useState(false);
  const ocultar = useEffectEvent(onOculto);

  function salir() {
    if (saliendo) return;
    setSaliendo(true);
    onSalir();
  }

  // En jsdom (y si el navegador no avisa del fin de la transición) se quita igual después del fundido.
  useEffect(() => {
    if (!saliendo) return;
    const t = setTimeout(() => ocultar(), DURACION_FUNDIDO_MS + 100);
    return () => clearTimeout(t);
  }, [saliendo]);

  return (
    <div className={`${estilos.capa} ${saliendo ? estilos.saliendo : ""}`}>
      <video
        className={estilos.video}
        src={src}
        autoPlay
        muted
        playsInline
        preload="auto"
        aria-label="Video de presentación del loteo"
        onEnded={salir}
        onError={salir}
      />
      <button type="button" className={estilos.saltar} onClick={salir}>
        Saltar video
      </button>
    </div>
  );
}

interface PropsSolo {
  src: string;
  /** Sin movimiento automático (prefers-reduced-motion): no arranca solo y muestra los controles. */
  reducido: boolean;
  onExplorar3D?: () => void;
  onVerPlano: () => void;
}

/** Modo "solo el video": el mapa 3D no se crea hasta que la persona lo pide (cada creación es una sesión de Google). */
export function VideoSolo({ src, reducido, onExplorar3D, onVerPlano }: PropsSolo) {
  const video = useRef<HTMLVideoElement>(null);
  const [terminado, setTerminado] = useState(false);
  const [fallo, setFallo] = useState(false);

  function verDeNuevo() {
    const v = video.current;
    if (!v) return;
    setTerminado(false);
    v.currentTime = 0;
    void v.play().catch(() => {});
  }

  return (
    <div className={`${estilos.solo} ${reducido ? estilos.conControles : ""}`}>
      {fallo ? (
        <p className={estilos.aviso} role="status">
          No pudimos cargar el video. Podés recorrer el loteo en el mapa.
        </p>
      ) : (
        <video
          ref={video}
          className={estilos.video}
          src={src}
          autoPlay={!reducido}
          controls={reducido}
          muted
          playsInline
          preload="auto"
          aria-label="Video de presentación del loteo"
          onEnded={() => setTerminado(true)}
          onError={() => setFallo(true)}
        />
      )}
      <div className={estilos.acciones}>
        {onExplorar3D && (
          <button type="button" className={estilos.principal} onClick={onExplorar3D}>
            Explorar el loteo en 3D
          </button>
        )}
        <button type="button" className={estilos.secundario} onClick={onVerPlano}>
          Ver el plano
        </button>
        {terminado && !fallo && (
          <button type="button" className={estilos.secundario} onClick={verDeNuevo}>
            Ver de nuevo
          </button>
        )}
      </div>
    </div>
  );
}
