import { ETIQUETA_TIPO, type Filtros, type Operacion, type TipoPropiedad } from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Boton } from "../../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../../componentes/Campo";
import estilos from "./PanelFiltros.module.css";

interface Props {
  operacion: Operacion;
  filtros: Filtros;
  opciones: { localidades: string[]; barrios: string[]; tipos: TipoPropiedad[] };
  cantidad: number;
  onAplicar: (f: Partial<Filtros>) => void;
}

type Borrador = Record<
  | "q"
  | "tipo"
  | "localidad"
  | "barrio"
  | "dormitorios"
  | "sup_min"
  | "sup_max"
  | "cochera"
  | "precio_min"
  | "precio_max"
  | "moneda",
  string
>;

const aBorrador = (f: Filtros): Borrador => ({
  q: f.q ?? "",
  tipo: f.tipo ?? "",
  localidad: f.localidad ?? "",
  barrio: f.barrio ?? "",
  dormitorios: f.dormitorios?.toString() ?? "",
  sup_min: f.sup_min?.toString() ?? "",
  sup_max: f.sup_max?.toString() ?? "",
  cochera: f.cochera ?? "",
  precio_min: f.precio_min?.toString() ?? "",
  precio_max: f.precio_max?.toString() ?? "",
  moneda: f.moneda ?? "",
});

/** Filtros del listado. Se aplican con "Filtrar" (como el sitio actual) y quedan en la URL. */
export function PanelFiltros({ operacion, filtros, opciones, cantidad, onAplicar }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState<Borrador>(() => aBorrador(filtros));
  // Si la URL cambia desde afuera (atrás/adelante, "Limpiar"), el formulario la acompaña.
  const [filtrosPrevios, setFiltrosPrevios] = useState(filtros);
  if (filtrosPrevios !== filtros) {
    setFiltrosPrevios(filtros);
    setBorrador(aBorrador(filtros));
  }

  const cambiar = (campo: keyof Borrador) => (e: { target: { value: string } }) =>
    setBorrador((b) => ({ ...b, [campo]: e.target.value }));
  const vivienda = operacion !== "loteo";

  function enviar(e: FormEvent) {
    e.preventDefault();
    // Los valores se validan al leerlos de la URL (parsearFiltros): acá solo se pasan.
    onAplicar(
      Object.fromEntries(Object.entries(borrador).filter(([, v]) => v.trim() !== "")) as Partial<Filtros>,
    );
    setAbierto(false);
  }

  return (
    <aside className={estilos.panel} aria-labelledby="titulo-filtros">
      <button
        type="button"
        className={estilos.alternar}
        aria-expanded={abierto}
        aria-controls="formulario-filtros"
        onClick={() => setAbierto((a) => !a)}
      >
        Filtros{cantidad > 0 && <span className={estilos.cantidad}>{cantidad}</span>}
      </button>
      <form
        id="formulario-filtros"
        className={abierto ? `${estilos.formulario} ${estilos.abierto}` : estilos.formulario}
        onSubmit={enviar}
        role="search"
        aria-label="Filtrar propiedades"
      >
        <h2 id="titulo-filtros" className={estilos.titulo}>
          Filtros
        </h2>
        <CampoTexto
          etiqueta="Buscar"
          placeholder="Palabra, calle, barrio…"
          maxLength={80}
          value={borrador.q}
          onChange={cambiar("q")}
        />
        {opciones.tipos.length > 1 && (
          <CampoSelect etiqueta="Tipo" value={borrador.tipo} onChange={cambiar("tipo")}>
            <option value="">Cualquiera</option>
            {opciones.tipos.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO[t]}
              </option>
            ))}
          </CampoSelect>
        )}
        <CampoSelect etiqueta="Localidad" value={borrador.localidad} onChange={cambiar("localidad")}>
          <option value="">Cualquiera</option>
          {opciones.localidades.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </CampoSelect>
        <CampoSelect etiqueta="Barrio" value={borrador.barrio} onChange={cambiar("barrio")}>
          <option value="">Cualquiera</option>
          {opciones.barrios.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </CampoSelect>
        {vivienda && (
          <CampoSelect etiqueta="Dormitorios" value={borrador.dormitorios} onChange={cambiar("dormitorios")}>
            <option value="">Cualquiera</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} o más
              </option>
            ))}
          </CampoSelect>
        )}
        <fieldset className={estilos.rango}>
          <legend>Superficie (m²)</legend>
          <CampoTexto
            etiqueta="Mínima"
            type="number"
            min={0}
            inputMode="numeric"
            value={borrador.sup_min}
            onChange={cambiar("sup_min")}
          />
          <CampoTexto
            etiqueta="Máxima"
            type="number"
            min={0}
            inputMode="numeric"
            value={borrador.sup_max}
            onChange={cambiar("sup_max")}
          />
        </fieldset>
        {vivienda && (
          <CampoSelect etiqueta="Cochera" value={borrador.cochera} onChange={cambiar("cochera")}>
            <option value="">Indistinto</option>
            <option value="si">Con cochera</option>
            <option value="no">Sin cochera</option>
          </CampoSelect>
        )}
        <fieldset className={estilos.rango}>
          <legend>Precio</legend>
          <CampoTexto
            etiqueta="Desde"
            type="number"
            min={0}
            inputMode="numeric"
            value={borrador.precio_min}
            onChange={cambiar("precio_min")}
          />
          <CampoTexto
            etiqueta="Hasta"
            type="number"
            min={0}
            inputMode="numeric"
            value={borrador.precio_max}
            onChange={cambiar("precio_max")}
          />
        </fieldset>
        <CampoSelect etiqueta="Moneda" value={borrador.moneda} onChange={cambiar("moneda")}>
          <option value="">Dólares y pesos</option>
          <option value="USD">Dólares</option>
          <option value="ARS">Pesos</option>
        </CampoSelect>
        <div className={estilos.acciones}>
          <Boton type="submit" anchoCompleto>
            Filtrar
          </Boton>
          {cantidad > 0 && (
            <Boton variante="fantasma" anchoCompleto onClick={() => onAplicar({})}>
              Limpiar filtros
            </Boton>
          )}
        </div>
      </form>
    </aside>
  );
}
