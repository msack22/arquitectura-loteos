import {
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_OPERACION,
  OPERACIONES,
  rutaPropiedad,
  type Operacion,
} from "@asociados/shared";
import { useState } from "react";
import { Link } from "react-router";
import { BotonLink } from "../../componentes/Boton";
import { Pestanas } from "../../componentes/Pestanas";
import { Tabla } from "../../componentes/Tabla";
import { usePropiedades } from "../../datos/propiedades";
import { precioTexto, ubicacionTexto } from "../../modulos/propiedades/presentacion";
import estilos from "../Panel.module.css";

type Filtro = Operacion | "todas";
const OPCIONES = [
  { id: "todas" as const, etiqueta: "Todas" },
  ...OPERACIONES.map((o) => ({ id: o, etiqueta: ETIQUETA_OPERACION[o] })),
];

export function Propiedades() {
  const { data, isPending, error } = usePropiedades();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const lista = (data ?? [])
    .filter((p) => filtro === "todas" || p.operacion === filtro)
    .sort((a, b) => b.id - a.id);

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Propiedades</h1>
          <p>Lo que se guarda acá se publica en el sitio.</p>
        </div>
        <BotonLink to="/panel/propiedades/nueva">Nueva propiedad</BotonLink>
      </div>
      <div className={estilos.barraHerramientas}>
        <Pestanas etiqueta="Operación" opciones={OPCIONES} valor={filtro} onCambiar={setFiltro} />
        <span className={estilos.suave}>{lista.length} propiedades</span>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>No pudimos cargar las propiedades.</p>
      ) : (
        <Tabla titulo="Propiedades">
          <thead>
            <tr>
              <th>Propiedad</th>
              <th>Operación</th>
              <th>Estado</th>
              <th className={estilos.numero}>Precio</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/panel/propiedades/${p.id}`} className={estilos.enlace}>
                    {p.titulo}
                  </Link>
                  <div className={estilos.suave}>
                    #{p.id} · {ubicacionTexto(p)}
                  </div>
                </td>
                <td>{ETIQUETA_OPERACION[p.operacion]}</td>
                <td>{ETIQUETA_ESTADO_PROPIEDAD[p.estado]}</td>
                <td className={estilos.numero}>{precioTexto(p)}</td>
                <td>
                  <div className={estilos.acciones}>
                    <BotonLink to={`/panel/propiedades/${p.id}`} variante="secundario" tamano="chico">
                      Editar
                    </BotonLink>
                    {p.operacion === "loteo" && (
                      <BotonLink to={`/panel/loteos/${p.id}`} variante="secundario" tamano="chico">
                        Lotes
                      </BotonLink>
                    )}
                    <BotonLink to={rutaPropiedad(p)} variante="fantasma" tamano="chico" target="_blank">
                      Ver en el sitio
                    </BotonLink>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </>
  );
}
