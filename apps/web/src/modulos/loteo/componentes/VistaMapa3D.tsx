import type { DatosLoteo } from "@asociados/shared";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Mapa3D } from "../mapa3d/Mapa3D";
import { EtiquetaFlotante } from "./EtiquetaFlotante";
import type { PropsVistaLotes } from "./Plano2D";
import estilos from "./VistaMapa3D.module.css";

interface Props extends PropsVistaLotes {
  clave: string;
  loteo: DatosLoteo;
  visible: boolean;
  /** Cambia cada vez que la persona pide "Ver todo el loteo". */
  pedidoVerTodo: number;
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
  pedidoVerTodo,
  onError,
}: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<Mapa3D | null>(null);
  const [listo, setListo] = useState(false);
  const [sobre, setSobre] = useState<{ id: string; x: number; y: number } | null>(null);
  const porId = useMemo(() => new Map(lotes.map((l) => [l.properties.id, l.properties])), [lotes]);

  const elegir = useEffectEvent((id: string | null) => onElegir(id));
  const fallar = useEffectEvent((error: unknown) => onError(error));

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
        alPasar: (id, x, y) => setSobre(id ? { id, x, y } : null),
        alElegir: (id) => elegir(id),
      },
    })
      .then((m) => {
        if (!m) return;
        if (cancelado) return m.destruir();
        mapa.current = m;
        setListo(true);
        m.animacionInicial();
      })
      .catch((error: unknown) => {
        if (!cancelado) fallar(error);
      });
    return () => {
      cancelado = true;
      mapa.current?.destruir();
      mapa.current = null;
      setListo(false);
    };
  }, [clave, loteo, lotes]);

  useEffect(() => {
    if (!listo || !mapa.current) return;
    mapa.current.elegir(elegido);
    if (elegido) mapa.current.volarALote(elegido);
  }, [elegido, listo]);

  useEffect(() => {
    if (listo && pedidoVerTodo > 0) mapa.current?.verTodo();
  }, [pedidoVerTodo, listo]);

  useEffect(() => {
    if (listo && visible) mapa.current?.redibujar();
  }, [visible, listo]);

  const loteSobre = sobre ? porId.get(sobre.id) : undefined;
  return (
    <div className={estilos.marco} hidden={!visible}>
      <div
        ref={contenedor}
        className={estilos.mapa}
        role="application"
        aria-label="Mapa 3D del loteo. Para recorrer los lotes con teclado usá el plano o la tabla."
      />
      {!listo && (
        <p className={estilos.cargando} role="status">
          Cargando mapa 3D…
        </p>
      )}
      {sobre && loteSobre && <EtiquetaFlotante lote={loteSobre} x={sobre.x} y={sobre.y} />}
    </div>
  );
}
