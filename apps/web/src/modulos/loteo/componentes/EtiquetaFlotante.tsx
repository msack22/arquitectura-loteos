import { ETIQUETA_ESTADO_LOTE, type Lote } from "@asociados/shared";
import { formatearPrecio, formatearSuperficie } from "../formato";
import estilos from "./EtiquetaFlotante.module.css";

/** Tooltip que sigue al puntero sobre un lote (plano 2D y mapa 3D). Es decorativo: la info está en la ficha. */
export function EtiquetaFlotante({ lote, x, y }: { lote: Lote; x: number; y: number }) {
  return (
    <div className={estilos.etiqueta} style={{ left: x + 14, top: y + 14 }} aria-hidden="true">
      <strong>Lote {lote.id}</strong>
      <span className={`${estilos.estado} ${estilos[lote.estado]}`}>{ETIQUETA_ESTADO_LOTE[lote.estado]}</span>
      <span>
        {formatearSuperficie(lote.superficie_m2)} · {formatearPrecio(lote.precio_usd)}
      </span>
    </div>
  );
}
