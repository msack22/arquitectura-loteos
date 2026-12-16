import { ESTADOS_LOTE, ETIQUETA_ESTADO_LOTE, type EstadoLote } from "@asociados/shared";
import { Boton } from "../../../componentes/Boton";
import estilos from "./Leyenda.module.css";

export function Leyenda({
  conteo,
  onVerTodo,
}: {
  conteo: Record<EstadoLote, number>;
  onVerTodo: () => void;
}) {
  return (
    <div className={estilos.leyenda}>
      <ul className={estilos.lista} aria-label="Lotes por estado">
        {ESTADOS_LOTE.map((e) => (
          <li key={e}>
            <span className={`${estilos.punto} ${estilos[e]}`} aria-hidden="true" />
            {ETIQUETA_ESTADO_LOTE[e]} <strong>{conteo[e]}</strong>
          </li>
        ))}
      </ul>
      <Boton variante="secundario" tamano="chico" onClick={onVerTodo}>
        Ver todo el loteo
      </Boton>
    </div>
  );
}
