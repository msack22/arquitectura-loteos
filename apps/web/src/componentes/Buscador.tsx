import { useState, type FormEvent } from "react";
import { Boton } from "./Boton";
import estilos from "./Buscador.module.css";

export interface CriteriosBusqueda {
  operacion: string;
  tipo: string;
  zona: string;
}

export function Buscador({ onBuscar }: { onBuscar: (c: CriteriosBusqueda) => void }) {
  const [criterios, setCriterios] = useState<CriteriosBusqueda>({
    operacion: "venta",
    tipo: "",
    zona: "",
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    onBuscar({ ...criterios, zona: criterios.zona.trim() });
  }

  return (
    <form className={estilos.buscador} onSubmit={enviar} role="search" aria-label="Buscar propiedades">
      <label className={estilos.campo}>
        <span className={estilos.etiqueta}>Operación</span>
        <select
          className={estilos.control}
          value={criterios.operacion}
          onChange={(e) => setCriterios({ ...criterios, operacion: e.target.value })}
        >
          <option value="venta">Venta</option>
          <option value="alquiler">Alquiler</option>
          <option value="loteo">Loteo</option>
        </select>
      </label>
      <label className={estilos.campo}>
        <span className={estilos.etiqueta}>Tipo</span>
        <select
          className={estilos.control}
          value={criterios.tipo}
          onChange={(e) => setCriterios({ ...criterios, tipo: e.target.value })}
        >
          <option value="">Cualquiera</option>
          <option value="casa">Casa</option>
          <option value="departamento">Departamento</option>
          <option value="duplex">Dúplex</option>
          <option value="terreno">Terreno</option>
          <option value="local">Local</option>
          <option value="galpon">Galpón</option>
          <option value="casa_quinta">Casa quinta</option>
        </select>
      </label>
      <label className={estilos.campo}>
        <span className={estilos.etiqueta}>Zona</span>
        <input
          className={estilos.control}
          placeholder="Barrio o localidad"
          maxLength={80}
          value={criterios.zona}
          onChange={(e) => setCriterios({ ...criterios, zona: e.target.value })}
        />
      </label>
      <Boton type="submit" className={estilos.boton}>
        Buscar
      </Boton>
    </form>
  );
}
