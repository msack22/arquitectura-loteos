import { useState, type FormEvent } from "react";
import { Boton } from "./Boton";
import estilos from "./Buscador.module.css";

export const OPERACIONES_BUSCADOR = [
  { valor: "", etiqueta: "Todas las operaciones" },
  { valor: "venta", etiqueta: "Venta" },
  { valor: "alquiler", etiqueta: "Alquiler" },
] as const;
export const TIPOS_BUSCADOR = [
  { valor: "", etiqueta: "Todos los tipos" },
  { valor: "casa", etiqueta: "Casa" },
  { valor: "departamento", etiqueta: "Departamento" },
  { valor: "terreno", etiqueta: "Terreno" },
] as const;

export interface CriteriosBusqueda {
  operacion: (typeof OPERACIONES_BUSCADOR)[number]["valor"];
  tipo: (typeof TIPOS_BUSCADOR)[number]["valor"];
}

/** Barra de búsqueda de la portada: operación, tipo y Buscar. Avisa los criterios al enviar. */
export function Buscador({ onBuscar }: { onBuscar: (c: CriteriosBusqueda) => void }) {
  const [criterios, setCriterios] = useState<CriteriosBusqueda>({ operacion: "", tipo: "" });

  function enviar(e: FormEvent) {
    e.preventDefault();
    onBuscar(criterios);
  }

  return (
    <form className={estilos.buscador} onSubmit={enviar} role="search" aria-label="Buscar propiedades">
      <label className={estilos.campo}>
        <span className="solo-lectores">Operación</span>
        <select
          className={estilos.control}
          value={criterios.operacion}
          onChange={(e) =>
            setCriterios({ ...criterios, operacion: e.target.value as CriteriosBusqueda["operacion"] })
          }
        >
          {OPERACIONES_BUSCADOR.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.etiqueta}
            </option>
          ))}
        </select>
      </label>
      <label className={estilos.campo}>
        <span className="solo-lectores">Tipo</span>
        <select
          className={estilos.control}
          value={criterios.tipo}
          onChange={(e) => setCriterios({ ...criterios, tipo: e.target.value as CriteriosBusqueda["tipo"] })}
        >
          {TIPOS_BUSCADOR.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.etiqueta}
            </option>
          ))}
        </select>
      </label>
      <Boton type="submit" className={estilos.boton}>
        Buscar
      </Boton>
    </form>
  );
}
