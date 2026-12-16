import {
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ETAPA,
  ETIQUETA_TIPO_OBRA,
  normalizar,
  type EstadoProyecto,
} from "@asociados/shared";
import { useState } from "react";
import { Link } from "react-router";
import { BotonLink } from "../../componentes/Boton";
import { Pestanas } from "../../componentes/Pestanas";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import { usePropiedades } from "../../datos/propiedades";
import { useProyectos } from "../../datos/proyectos";
import { ubicacionTexto } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

type Filtro = "en_marcha" | EstadoProyecto | "todos";
const OPCIONES: { id: Filtro; etiqueta: string }[] = [
  { id: "en_marcha", etiqueta: "En marcha" },
  { id: "terminado", etiqueta: "Terminados" },
  { id: "todos", etiqueta: "Todos" },
];

export function Proyectos() {
  const { data, isPending, error } = useProyectos();
  const propiedades = usePropiedades().data ?? [];
  const [filtro, setFiltro] = useState<Filtro>("en_marcha");
  const [busqueda, setBusqueda] = useState("");
  const q = normalizar(busqueda.trim());
  const lista = (data ?? []).filter(
    (p) =>
      (filtro === "todos" ||
        (filtro === "en_marcha" ? p.estado === "activo" || p.estado === "pausado" : p.estado === filtro)) &&
      (!q || normalizar(`${p.nombre} ${p.cliente.nombre}`).includes(q)),
  );

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Proyectos</h1>
          <p>Cada encargo con sus etapas, honorarios, cobros y línea de tiempo.</p>
        </div>
        <BotonLink to="/panel/proyectos/nuevo">Nuevo proyecto</BotonLink>
      </div>
      <div className={estilos.barraHerramientas}>
        <Pestanas etiqueta="Estado" opciones={OPCIONES} valor={filtro} onCambiar={setFiltro} />
        <input
          type="search"
          className={propio.buscar}
          placeholder="Buscar por proyecto o cliente"
          aria-label="Buscar proyecto o cliente"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : lista.length === 0 ? (
        <p>{data?.length ? "Ningún proyecto coincide." : "Todavía no hay proyectos. Cargá el primero."}</p>
      ) : (
        <Tabla titulo="Proyectos">
          <thead>
            <tr>
              <th>Proyecto</th>
              <th>Ubicación</th>
              <th>Obra</th>
              <th>Etapa actual</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <Link to={`/panel/proyectos/${p.id}`} className={estilos.enlace}>
                    {p.nombre}
                  </Link>
                  <div className={estilos.suave}>{p.cliente.nombre}</div>
                </th>
                <td>{ubicacionTexto(p.ubicacion, propiedades)}</td>
                <td>{ETIQUETA_TIPO_OBRA[p.tipo_obra]}</td>
                <td>{p.etapa_actual ? ETIQUETA_ETAPA[p.etapa_actual] : "Todas terminadas"}</td>
                <td>
                  <span className={propio.chip} data-estado={p.estado}>
                    {ETIQUETA_ESTADO_PROYECTO[p.estado]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </>
  );
}
