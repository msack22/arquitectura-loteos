import { ESTADOS_LOTE, ETIQUETA_ESTADO_LOTE, type EstadoLote, type Lote } from "@asociados/shared";
import { useState } from "react";
import { ChipEstado } from "../../../componentes/ChipEstado";
import { Pestanas } from "../../../componentes/Pestanas";
import { Tabla } from "../../../componentes/Tabla";
import { formatearPrecio, formatearSuperficie } from "../formato";
import estilos from "./TablaLotes.module.css";

type Filtro = "todos" | EstadoLote;

interface Props {
  lotes: readonly Lote[];
  conteo: Record<EstadoLote, number>;
  elegido: string | null;
  onVer: (id: string) => void;
}

export function TablaLotes({ lotes, conteo, elegido, onVer }: Props) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const opciones = [
    { id: "todos" as const, etiqueta: `Todos (${lotes.length})` },
    ...ESTADOS_LOTE.map((e) => ({ id: e, etiqueta: `${ETIQUETA_ESTADO_LOTE[e]}s (${conteo[e]})` })),
  ];
  const visibles = filtro === "todos" ? lotes : lotes.filter((l) => l.estado === filtro);

  return (
    <div className={estilos.bloque}>
      <Pestanas
        etiqueta="Filtrar lotes por estado"
        opciones={opciones}
        valor={filtro}
        onCambiar={setFiltro}
      />
      <Tabla titulo="Lotes del loteo">
        <thead>
          <tr>
            <th scope="col">Lote</th>
            <th scope="col">Manzana</th>
            <th scope="col">Superficie</th>
            <th scope="col">Precio</th>
            <th scope="col">Estado</th>
            <th scope="col">
              <span className="solo-lectores">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((l) => (
            <tr key={l.id} className={l.id === elegido ? estilos.elegida : undefined}>
              <th scope="row">{l.id}</th>
              <td>{l.manzana}</td>
              <td>{formatearSuperficie(l.superficie_m2)}</td>
              <td>{l.estado === "vendido" ? "—" : formatearPrecio(l.precio_usd)}</td>
              <td>
                <ChipEstado estado={l.estado} />
              </td>
              <td>
                <button type="button" className={estilos.ver} onClick={() => onVer(l.id)}>
                  Ver en el mapa<span className="solo-lectores"> el lote {l.id}</span>
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    </div>
  );
}
