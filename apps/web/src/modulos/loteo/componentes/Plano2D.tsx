import { ETIQUETA_ESTADO_LOTE, type Calle, type LoteGeoJSON } from "@asociados/shared";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatearSuperficie } from "../formato";
import { proyectarAPlano } from "../geometria";
import { EtiquetaFlotante } from "./EtiquetaFlotante";
import estilos from "./Plano2D.module.css";

export interface PropsVistaLotes {
  lotes: readonly LoteGeoJSON[];
  elegido: string | null;
  onElegir: (id: string | null) => void;
}

interface Props extends PropsVistaLotes {
  /** Calles de alrededor, para ubicarse. */
  calles?: readonly Calle[];
  /** Crédito de los datos de las calles (por ejemplo, OpenStreetMap). */
  creditoCalles?: string;
}

/**
 * Plano del loteo en SVG: no usa servicios externos, anda con teclado y es la vista de respaldo del 3D.
 * Con calles, muestra también el entorno con sus nombres para que el visitante se ubique.
 */
export function Plano2D({ lotes, elegido, onElegir, calles = [], creditoCalles = "" }: Props) {
  const plano = useMemo(() => proyectarAPlano(lotes, 1000, 16, calles), [lotes, calles]);
  const porId = useMemo(() => new Map(lotes.map((l) => [l.properties.id, l.properties])), [lotes]);
  const marco = useRef<HTMLDivElement>(null);
  const prefijo = `plano${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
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
        {plano.tramos.length > 0 && (
          <g aria-hidden="true">
            {plano.tramos.map((t, i) => (
              <path key={`b${i}`} d={t.d} strokeWidth={t.ancho + 3} className={estilos.cordon} />
            ))}
            {plano.tramos.map((t, i) => (
              <path
                key={`c${i}`}
                d={t.d}
                strokeWidth={t.ancho}
                className={`${estilos.calle} ${t.principal ? estilos.principal : ""}`}
              />
            ))}
          </g>
        )}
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
        {plano.rotulos.length > 0 && (
          <g aria-hidden="true">
            {plano.rotulos.map((r, i) => (
              <g key={r.texto}>
                <path id={`${prefijo}calle${i}`} d={r.d} fill="none" />
                <text fontSize={r.tamano} className={estilos.nombreCalle}>
                  <textPath href={`#${prefijo}calle${i}`} startOffset="50%">
                    {r.texto}
                  </textPath>
                </text>
              </g>
            ))}
          </g>
        )}
      </svg>
      {plano.tramos.length > 0 && creditoCalles && <p className={estilos.credito}>{creditoCalles}</p>}
      {sobre && loteSobre && <EtiquetaFlotante lote={loteSobre} x={sobre.x} y={sobre.y} />}
    </div>
  );
}
