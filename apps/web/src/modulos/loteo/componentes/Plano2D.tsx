import { ETIQUETA_ESTADO_LOTE, type LoteGeoJSON } from "@asociados/shared";
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatearSuperficie } from "../formato";
import { proyectarAPlano } from "../geometria";
import { EtiquetaFlotante } from "./EtiquetaFlotante";
import estilos from "./Plano2D.module.css";

export interface PropsVistaLotes {
  lotes: readonly LoteGeoJSON[];
  elegido: string | null;
  onElegir: (id: string | null) => void;
}

/** Plano del loteo en SVG: no usa servicios externos, anda con teclado y es la vista de respaldo del 3D. */
export function Plano2D({ lotes, elegido, onElegir }: PropsVistaLotes) {
  const plano = useMemo(() => proyectarAPlano(lotes), [lotes]);
  const porId = useMemo(() => new Map(lotes.map((l) => [l.properties.id, l.properties])), [lotes]);
  const marco = useRef<HTMLDivElement>(null);
  const [sobre, setSobre] = useState<{ id: string; x: number; y: number } | null>(null);

  function mover(e: PointerEvent, id: string) {
    const r = marco.current?.getBoundingClientRect();
    if (r) setSobre({ id, x: e.clientX - r.left, y: e.clientY - r.top });
  }
  function teclado(e: KeyboardEvent, id: string) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    onElegir(id);
  }
  const loteSobre = sobre ? porId.get(sobre.id) : undefined;

  return (
    <div ref={marco} className={estilos.marco}>
      <svg
        viewBox={`0 0 ${plano.ancho} ${plano.alto.toFixed(0)}`}
        className={estilos.svg}
        role="group"
        aria-label="Plano del loteo. Elegí un lote para ver su ficha."
      >
        {plano.poligonos.map((p) => {
          const lote = porId.get(p.id);
          if (!lote) return null;
          const activo = p.id === elegido;
          return (
            <g key={p.id}>
              <polygon
                points={p.puntos}
                className={`${estilos.lote} ${estilos[lote.estado]} ${activo ? estilos.elegido : ""}`}
                role="button"
                tabIndex={0}
                aria-pressed={activo}
                aria-label={`Lote ${lote.id}, ${ETIQUETA_ESTADO_LOTE[lote.estado]}, ${formatearSuperficie(lote.superficie_m2)}`}
                onClick={() => onElegir(p.id)}
                onKeyDown={(e) => teclado(e, p.id)}
                onPointerMove={(e) => mover(e, p.id)}
                onPointerLeave={() => setSobre(null)}
              />
              <text
                x={p.centro[0]}
                y={p.centro[1]}
                fontSize={plano.tamanoTexto}
                className={estilos.numero}
                aria-hidden="true"
              >
                {lote.lote}
              </text>
            </g>
          );
        })}
      </svg>
      {sobre && loteSobre && <EtiquetaFlotante lote={loteSobre} x={sobre.x} y={sobre.y} />}
    </div>
  );
}
