import { ETIQUETA_ESTADO_LOTE, type EstadoLote } from "@asociados/shared";
import estilos from "./ChipEstado.module.css";

export function ChipEstado({ estado }: { estado: EstadoLote }) {
  return (
    <span className={`${estilos.chip} ${estilos[estado]}`}>
      <span className={estilos.punto} aria-hidden="true" />
      {ETIQUETA_ESTADO_LOTE[estado]}
    </span>
  );
}
