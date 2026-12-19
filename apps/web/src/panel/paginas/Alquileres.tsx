import { ETIQUETA_ESTADO_CONTRATO, ETIQUETA_INDICE_ALQUILER, normalizar } from "@asociados/shared";
import { useState } from "react";
import { Link } from "react-router";
import { BotonLink } from "../../componentes/Boton";
import { Pestanas } from "../../componentes/Pestanas";
import { Tabla } from "../../componentes/Tabla";
import { useAlquileres } from "../../datos/alquileres";
import { mensajeDeError } from "../../datos/api";
import alq from "../alquileres/Alquileres.module.css";
import { ListaAvisos } from "../alquileres/ListaAvisos";
import { montoTexto } from "../alquileres/presentacion";
import { fechaCorta } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

type Filtro = "activos" | "todos";
const OPCIONES: { id: Filtro; etiqueta: string }[] = [
  { id: "activos", etiqueta: "Vigentes" },
  { id: "todos", etiqueta: "Todos" },
];

/** Contratos de alquiler: arriba lo que hay que hacer (ajustes, índices, cobros, fines de contrato). */
export function Alquileres() {
  const { data, isPending, error } = useAlquileres();
  const [filtro, setFiltro] = useState<Filtro>("activos");
  const [busqueda, setBusqueda] = useState("");
  const q = normalizar(busqueda.trim());
  const lista = (data?.contratos ?? []).filter(
    (c) =>
      (filtro === "todos" || c.estado === "vigente" || c.estado === "por_empezar") &&
      (!q || normalizar(`${c.inmueble} ${c.locatario}`).includes(q)),
  );

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Alquileres</h1>
          <p>Cada contrato con su índice: el ajuste se calcula solo con los valores cargados en Índices.</p>
        </div>
        <BotonLink to="/panel/alquileres/nuevo">Nuevo contrato</BotonLink>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : !data ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : (
        <>
          <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-avisos">
            <h2 id="titulo-avisos">Avisos</h2>
            {data.avisos.length === 0 ? (
              <p className={estilos.suave}>Nada pendiente: no hay ajustes, cobros ni vencimientos cerca.</p>
            ) : (
              <ListaAvisos avisos={data.avisos} conInmueble />
            )}
          </section>
          <div className={estilos.barraHerramientas}>
            <Pestanas etiqueta="Estado" opciones={OPCIONES} valor={filtro} onCambiar={setFiltro} />
            <input
              type="search"
              className={propio.buscar}
              placeholder="Buscar por inmueble o inquilino"
              aria-label="Buscar inmueble o inquilino"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          {lista.length === 0 ? (
            <p>
              {data.contratos.length
                ? "Ningún contrato coincide."
                : "Todavía no hay contratos. Cargá el primero."}
            </p>
          ) : (
            <Tabla titulo="Contratos de alquiler">
              <thead>
                <tr>
                  <th>Inmueble</th>
                  <th>Índice</th>
                  <th>Alquiler actual</th>
                  <th>Próximo ajuste</th>
                  <th>Vigencia</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      <Link to={`/panel/alquileres/${c.id}`} className={estilos.enlace}>
                        {c.inmueble}
                      </Link>
                      <div className={estilos.suave}>{c.locatario}</div>
                    </th>
                    <td>{ETIQUETA_INDICE_ALQUILER[c.indice]}</td>
                    <td className={estilos.numero}>{montoTexto(c.monto_actual, c.moneda)}</td>
                    <td>{c.proximo_ajuste_el ? fechaCorta(c.proximo_ajuste_el) : "—"}</td>
                    <td>
                      {fechaCorta(c.inicio_el)} al {fechaCorta(c.fin_el)}
                    </td>
                    <td>
                      <span className={alq.chip} data-estado={c.estado}>
                        {ETIQUETA_ESTADO_CONTRATO[c.estado]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          )}
        </>
      )}
    </>
  );
}
