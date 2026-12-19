import { DIAS_AVISO_VENCIMIENTO, ETIQUETA_ESTADO_TRAMITE } from "@asociados/shared";
import { Link } from "react-router";
import { BotonLink } from "../../componentes/Boton";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import { useVencimientos } from "../../datos/tramites";
import { fechaCorta } from "../proyectos/presentacion";
import { textoAviso } from "../tramites/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

/** Avisos: los trámites abiertos que ya vencieron o vencen pronto, de todos los proyectos. */
export function Tramites() {
  const { data, isPending, error } = useVencimientos();
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Trámites</h1>
          <p>
            Avisos de vencimiento de todos los proyectos: los vencidos y los que vencen en los próximos{" "}
            {DIAS_AVISO_VENCIMIENTO} días. Cada trámite se carga desde su proyecto.
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to="/panel/tramites/plantillas" variante="secundario">
            Plantillas de trámites
          </BotonLink>
        </div>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <section className={`${estilos.tarjeta} ${propio.seccion}`}>
          <h2>Nada por vencer</h2>
          <p className={estilos.suave}>
            Ningún trámite abierto vence en los próximos {DIAS_AVISO_VENCIMIENTO} días.
          </p>
        </section>
      ) : (
        <Tabla titulo="Trámites por vencer">
          <thead>
            <tr>
              <th>Vence</th>
              <th>Trámite</th>
              <th>Proyecto</th>
              <th>Estado</th>
              <th>Expediente</th>
            </tr>
          </thead>
          <tbody>
            {data.map((t) => (
              <tr key={t.id}>
                <td>
                  <span className={propio.aviso} data-aviso={t.aviso}>
                    {textoAviso(t) ?? fechaCorta(t.vence_el)}
                  </span>
                </td>
                <td>
                  <Link to={`/panel/tramites/${t.id}`} className={estilos.enlace}>
                    {t.nombre}
                  </Link>
                  <br />
                  <span className={estilos.suave}>{t.ente}</span>
                </td>
                <td>
                  <Link to={`/panel/proyectos/${t.proyecto.id}`} className={estilos.enlace}>
                    {t.proyecto.nombre}
                  </Link>
                </td>
                <td>
                  <span className={propio.chip} data-estado={t.estado}>
                    {ETIQUETA_ESTADO_TRAMITE[t.estado]}
                  </span>
                </td>
                <td>{t.expediente ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </>
  );
}
