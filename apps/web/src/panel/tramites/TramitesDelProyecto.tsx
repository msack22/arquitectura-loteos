import { ETIQUETA_ESTADO_TRAMITE } from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useCrearTramite, usePlantillasTramite, useTramitesDelProyecto } from "../../datos/tramites";
import { textoAviso } from "./presentacion";
import estilos from "../Panel.module.css";
import propio from "../paginas/Proyectos.module.css";

const A_MANO = "a-mano";

/** Los trámites del proyecto con su estado y avisos, y el alta desde una plantilla o a mano. */
export function TramitesDelProyecto({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = useTramitesDelProyecto(proyectoId);
  const plantillas = usePlantillasTramite();
  const crear = useCrearTramite(proyectoId);
  const navegar = useNavigate();
  const [eleccion, setEleccion] = useState("");
  const [aMano, setAMano] = useState({ nombre: "", ente: "", municipio: "Gualeguaychú" });
  const [mensaje, setMensaje] = useState("");
  const activas = (plantillas.data ?? []).filter((p) => p.activa);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!eleccion) return setMensaje("Elegí un trámite.");
    if (eleccion === A_MANO && (!aMano.nombre.trim() || !aMano.ente.trim() || !aMano.municipio.trim())) {
      return setMensaje("Completá el nombre, el ente y el municipio.");
    }
    crear.mutate(eleccion === A_MANO ? aMano : { plantilla_id: Number(eleccion) }, {
      onSuccess: (t) => void navegar(`/panel/tramites/${t.id}`),
      onError: (err) => setMensaje(mensajeDeError(err)),
    });
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-tramites">
      <h2 id="titulo-tramites">Trámites</h2>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay trámites.</p>
      ) : (
        <ul className={propio.listaSimple}>
          {data.map((t) => (
            <li key={t.id}>
              <Link to={`/panel/tramites/${t.id}`} className={estilos.enlace}>
                {t.nombre}
              </Link>
              <span className={propio.chip} data-estado={t.estado}>
                {ETIQUETA_ESTADO_TRAMITE[t.estado]}
              </span>
              <span className={estilos.suave}>
                {t.ente}
                {t.requisitos_total > 0 && ` · requisitos ${t.requisitos_listos} de ${t.requisitos_total}`}
              </span>
              {textoAviso(t) && (
                <span className={propio.aviso} data-aviso={t.aviso}>
                  {textoAviso(t)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Alta de trámite">
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Nuevo trámite"
            value={eleccion}
            onChange={(e) => setEleccion(e.target.value)}
            error={mensaje || undefined}
            ayuda={
              plantillas.data && plantillas.data.length === 0
                ? "No hay plantillas: cargalas en Trámites › Plantillas."
                : undefined
            }
          >
            <option value="">Elegí…</option>
            {activas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} ({p.municipio})
              </option>
            ))}
            <option value={A_MANO}>Otro (a mano)</option>
          </CampoSelect>
          {eleccion === A_MANO && (
            <>
              <CampoTexto
                etiqueta="Nombre del trámite"
                value={aMano.nombre}
                maxLength={120}
                onChange={(e) => setAMano({ ...aMano, nombre: e.target.value })}
              />
              <CampoTexto
                etiqueta="Ente"
                value={aMano.ente}
                maxLength={120}
                onChange={(e) => setAMano({ ...aMano, ente: e.target.value })}
              />
              <CampoTexto
                etiqueta="Municipio"
                value={aMano.municipio}
                maxLength={80}
                onChange={(e) => setAMano({ ...aMano, municipio: e.target.value })}
              />
            </>
          )}
        </div>
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={crear.isPending}>
            {crear.isPending ? "Creando…" : "Agregar trámite"}
          </Boton>
        </div>
      </form>
    </section>
  );
}
