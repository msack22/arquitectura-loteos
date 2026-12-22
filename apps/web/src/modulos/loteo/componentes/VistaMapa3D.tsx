import type { DatosLoteo } from "@asociados/shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Mapa3D } from "../mapa3d/Mapa3D";
import type { PropsVistaLotes } from "./Plano2D";
import estilos from "./VistaMapa3D.module.css";

interface Props extends PropsVistaLotes {
  clave: string;
  loteo: DatosLoteo;
  visible: boolean;
  /** false mientras corre el video de entrada: el 3D se prepara por detrás y espera para mostrarse. */
  arrancar?: boolean;
  /** Cambia cada vez que la persona pide "Ver todo el loteo". */
  pedidoVerTodo: number;
  /** Lote desde el que se mira ("Ver desde el lote"), o null. */
  desdeLote: string | null;
  onElegirPanorama: (id: string) => void;
  onError: (error: unknown) => void;
}

/**
 * Monta el mapa 3D una sola vez: cada creación pide el mapa a Google y cuenta como una sesión del cupo gratis.
 * Por eso se oculta (no se desmonta) cuando la persona vuelve al plano.
 */
export function VistaMapa3D({
  clave,
  loteo,
  lotes,
  elegido,
  onElegir,
  visible,
  arrancar = true,
  pedidoVerTodo,
  desdeLote,
  onElegirPanorama,
  onError,
}: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<Mapa3D | null>(null);
  const [listo, setListo] = useState(false);
  const [preparado, setPreparado] = useState(false);
  const [avance, setAvance] = useState(0);

  const elegir = useEffectEvent((id: string | null) => onElegir(id));
  const fallar = useEffectEvent((error: unknown) => onError(error));
  const abrirPanorama = useEffectEvent((id: string) => onElegirPanorama(id));
  // Al salir de "Ver desde el lote" la cámara vuelve al lote elegido en ese momento.
  const salirDeVista = useEffectEvent(() => mapa.current?.salirDeVistaDesdeLote(elegido));

  useEffect(() => {
    const elemento = contenedor.current;
    if (!elemento) return;
    let cancelado = false;
    Mapa3D.crear(elemento, {
      clave,
      loteo,
      lotes,
      cancelado: () => cancelado,
      eventos: {
        alPasar: () => {}, // el rótulo del lote lo dibuja el propio mapa, fijo sobre el lote
        alElegir: (id) => elegir(id),
        alElegirPanorama: (id) => abrirPanorama(id),
      },
    })
      .then(async (m) => {
        if (!m) return;
        if (cancelado) return m.destruir();
        mapa.current = m;
        // Tapado hasta que la vista de partida está nítida; después se funde y arranca la llegada.
        await m.prepararInicio((a) => {
          if (!cancelado) setAvance(a);
        });
        if (!cancelado) setPreparado(true);
      })
      .catch((error: unknown) => {
        if (!cancelado) fallar(error);
      });
    return () => {
      cancelado = true;
      mapa.current?.destruir();
      mapa.current = null;
      setListo(false);
      setPreparado(false);
    };
  }, [clave, loteo, lotes]);

  // Se destapa y arranca la llegada cuando la vista está lista y nada la tapa (por ejemplo, el video de entrada).
  useEffect(() => {
    if (!preparado || !arrancar || listo || !mapa.current) return;
    setListo(true);
    mapa.current.animacionInicial();
  }, [preparado, arrancar, listo]);

  // Abrir de antemano las conexiones con Google y con el CDN de Cesium: ahorra la negociación al pedir las fotos.
  useEffect(() => {
    const enlaces = ["https://tile.googleapis.com", "https://cdn.jsdelivr.net"].map((href) => {
      const l = document.createElement("link");
      l.rel = "preconnect";
      l.href = href;
      l.crossOrigin = "anonymous";
      document.head.append(l);
      return l;
    });
    return () => enlaces.forEach((l) => l.remove());
  }, []);

  useEffect(() => {
    if (!listo || !mapa.current) return;
    mapa.current.elegir(elegido);
    if (elegido) mapa.current.volarALote(elegido);
  }, [elegido, listo]);

  useEffect(() => {
    if (listo && pedidoVerTodo > 0) mapa.current?.verTodo();
  }, [pedidoVerTodo, listo]);

  useEffect(() => {
    if (!listo || !mapa.current) return;
    if (desdeLote) mapa.current.vistaDesdeLote(desdeLote);
    else salirDeVista();
  }, [desdeLote, listo]);

  useEffect(() => {
    if (listo && visible) mapa.current?.redibujar();
  }, [visible, listo]);

  return (
    <div className={estilos.marco} hidden={!visible}>
      <div
        ref={contenedor}
        className={estilos.mapa}
        role="application"
        aria-label="Mapa 3D del loteo. Para recorrer los lotes con teclado usá el plano o la tabla."
      />
      <div className={`${estilos.cargando} ${listo ? estilos.revelado : ""}`} aria-hidden={listo}>
        <p role="status">{listo ? "" : "Preparando la vista 3D…"}</p>
        <div className={estilos.barra}>
          <span style={{ transform: `scaleX(${Math.max(0.06, avance)})` }} />
        </div>
      </div>
    </div>
  );
}
