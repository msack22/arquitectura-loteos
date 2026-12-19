import {
  ETIQUETA_TIPO_ASIENTO,
  nombreAsiento,
  TIPOS_ASIENTO,
  urlArchivoObra,
  type Asiento,
  type Pendiente,
  type TipoAsiento,
} from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import {
  useAnularAsiento,
  useBorrarPendiente,
  useCrearPendiente,
  useEmitirAsiento,
  useLibroDeObra,
  useMarcarPendiente,
  usePendientes,
  useVisitas,
} from "../../datos/seguimiento";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import comun from "../paginas/Proyectos.module.css";
import propio from "./Seguimiento.module.css";

const VISITAS_A_LA_VISTA = 3;

/** Las últimas visitas con sus fotos, y el acceso a cargar una nueva desde el celular. */
export function VisitasDelProyecto({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = useVisitas(proyectoId);
  const [todas, setTodas] = useState(false);
  const lista = todas ? data : data?.slice(0, VISITAS_A_LA_VISTA);
  return (
    <section className={`${estilos.tarjeta} ${comun.seccion}`} aria-labelledby="titulo-visitas">
      <div className={propio.cabecera}>
        <h2 id="titulo-visitas">Visitas de obra</h2>
        <BotonLink to={`/panel/proyectos/${proyectoId}/visitas/nueva`} tamano="chico">
          Cargar visita
        </BotonLink>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>
          Todavía no hay visitas. Cargá la primera desde el celular, en la obra.
        </p>
      ) : (
        <>
          <ul className={propio.visitas}>
            {lista!.map((v) => (
              <li key={v.id}>
                <div className={propio.filaVisita}>
                  <Link to={`/panel/visitas/${v.id}`} className={estilos.enlace}>
                    {fechaCorta(v.fecha)}
                  </Link>
                  <span className={estilos.suave}>
                    {v.cargada_por}
                    {v.fotos.length > 0 && ` · ${v.fotos.length} ${v.fotos.length === 1 ? "foto" : "fotos"}`}
                    {!v.visible_cliente && " · solo para el estudio"}
                  </span>
                </div>
                <p className={propio.observaciones}>{v.observaciones}</p>
                {v.fotos.length > 0 && (
                  <ul
                    className={propio.miniaturas}
                    aria-label={`Fotos de la visita del ${fechaCorta(v.fecha)}`}
                  >
                    {v.fotos.slice(0, 4).map((f, i) => (
                      <li key={f.archivo}>
                        <a href={urlArchivoObra(f.archivo)} target="_blank" rel="noopener noreferrer">
                          <img
                            src={urlArchivoObra(f.archivo)}
                            alt={f.nota ?? `Foto ${i + 1}`}
                            loading="lazy"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {data.length > VISITAS_A_LA_VISTA && (
            <Boton variante="fantasma" tamano="chico" onClick={() => setTodas((t) => !t)}>
              {todas ? "Ver menos" : `Ver las ${data.length} visitas`}
            </Boton>
          )}
        </>
      )}
    </section>
  );
}

/** Órdenes de servicio y notas de pedido, con alta, anulación y PDF. */
export function LibroDeObra({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = useLibroDeObra(proyectoId);
  const emitir = useEmitirAsiento(proyectoId);
  const [tipo, setTipo] = useState<TipoAsiento>("orden_servicio");
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [asunto, setAsunto] = useState("");
  const [texto, setTexto] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!asunto.trim() || !texto.trim()) return setMensaje("Completá el asunto y el contenido.");
    try {
      const a = await emitir.mutateAsync({ tipo, fecha, asunto, texto });
      setAsunto("");
      setTexto("");
      setMensaje(`Se emitió la ${nombreAsiento(a)}.`);
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  const ordenados = [...(data ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  return (
    <section className={`${estilos.tarjeta} ${comun.seccion}`} aria-labelledby="titulo-libro">
      <div className={propio.cabecera}>
        <h2 id="titulo-libro">Libro de obra</h2>
        {data && data.length > 0 && (
          <a
            href={`/api/panel/proyectos/${proyectoId}/libro-de-obra/pdf`}
            className={estilos.enlace}
            download
          >
            Descargar PDF
          </a>
        )}
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : ordenados.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay órdenes de servicio ni notas de pedido.</p>
      ) : (
        <ul className={propio.asientos}>
          {ordenados.map((a) => (
            <FilaAsiento key={a.id} asiento={a} proyectoId={proyectoId} />
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => void enviar(e)}
        noValidate
        className={comun.formulario}
        aria-label="Nuevo asiento"
      >
        <div className={comun.fila}>
          <CampoSelect etiqueta="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoAsiento)}>
            {TIPOS_ASIENTO.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_ASIENTO[t]}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Fecha"
            type="date"
            value={fecha}
            max={hoyEnArgentina()}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>
        <CampoTexto
          etiqueta="Asunto"
          value={asunto}
          maxLength={120}
          onChange={(e) => setAsunto(e.target.value)}
        />
        <CampoAreaTexto
          etiqueta="Contenido"
          value={texto}
          rows={4}
          maxLength={6000}
          onChange={(e) => setTexto(e.target.value)}
          ayuda="Una vez emitido no se puede editar: si hay un error, se anula y se emite otro."
        />
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={emitir.isPending}>
            {emitir.isPending ? "Emitiendo…" : `Emitir ${ETIQUETA_TIPO_ASIENTO[tipo].toLowerCase()}`}
          </Boton>
        </div>
        {mensaje && (
          <p className={emitir.isError ? estilos.error : estilos.suave} role="status">
            {mensaje}
          </p>
        )}
      </form>
    </section>
  );
}

function FilaAsiento({ asiento: a, proyectoId }: { asiento: Asiento; proyectoId: number }) {
  const anular = useAnularAsiento(proyectoId);
  const [error, setError] = useState("");
  async function pedirAnulacion() {
    const motivo = window.prompt(`¿Por qué se anula la ${nombreAsiento(a)}?`)?.trim();
    if (!motivo) return;
    try {
      await anular.mutateAsync({ id: a.id, motivo });
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }
  return (
    <li className={a.anulacion ? propio.anulado : undefined}>
      <details>
        <summary>
          <strong>{nombreAsiento(a)}</strong> · {a.asunto}{" "}
          <span className={estilos.suave}>
            {fechaCorta(a.fecha)}
            {a.anulacion && " · anulada"}
          </span>
        </summary>
        <p className={propio.observaciones}>{a.texto}</p>
        <p className={estilos.suave}>
          {ETIQUETA_TIPO_ASIENTO[a.tipo]} emitida por {a.emitido_por}.
          {a.anulacion && ` Anulada por ${a.anulacion.por}: ${a.anulacion.motivo}`}
        </p>
        {!a.anulacion && (
          <Boton
            variante="fantasma"
            tamano="chico"
            onClick={() => void pedirAnulacion()}
            disabled={anular.isPending}
          >
            Anular
          </Boton>
        )}
        {error && (
          <p className={estilos.error} role="alert">
            {error}
          </p>
        )}
      </details>
    </li>
  );
}

/** Lo que falta hacer en la obra: se tilda al resolverlo. */
export function PendientesDelProyecto({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = usePendientes(proyectoId);
  const crear = useCrearPendiente(proyectoId);
  const [texto, setTexto] = useState("");
  const [responsable, setResponsable] = useState("");
  const [vence, setVence] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!texto.trim()) return setMensaje("Escribí el pendiente.");
    try {
      await crear.mutateAsync({ texto, responsable: responsable || null, vence_el: vence || null });
      setTexto("");
      setResponsable("");
      setVence("");
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  const abiertos = data?.filter((p) => !p.hecho).length ?? 0;
  return (
    <section className={`${estilos.tarjeta} ${comun.seccion}`} aria-labelledby="titulo-pendientes">
      <h2 id="titulo-pendientes">
        Pendientes {data && <span className={estilos.suave}>({abiertos} abiertos)</span>}
      </h2>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>No hay pendientes.</p>
      ) : (
        <ul className={propio.pendientes}>
          {data.map((p) => (
            <FilaPendiente key={p.id} pendiente={p} proyectoId={proyectoId} />
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => void enviar(e)}
        noValidate
        className={comun.formulario}
        aria-label="Nuevo pendiente"
      >
        <CampoTexto
          etiqueta="Nuevo pendiente"
          value={texto}
          maxLength={300}
          onChange={(e) => setTexto(e.target.value)}
        />
        <div className={comun.fila}>
          <CampoTexto
            etiqueta="Responsable (opcional)"
            value={responsable}
            maxLength={80}
            onChange={(e) => setResponsable(e.target.value)}
          />
          <CampoTexto
            etiqueta="Para cuándo (opcional)"
            type="date"
            value={vence}
            onChange={(e) => setVence(e.target.value)}
          />
        </div>
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={crear.isPending}>
            Agregar pendiente
          </Boton>
        </div>
        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
      </form>
    </section>
  );
}

function FilaPendiente({ pendiente: p, proyectoId }: { pendiente: Pendiente; proyectoId: number }) {
  const marcar = useMarcarPendiente(proyectoId);
  const borrar = useBorrarPendiente(proyectoId);
  const [error, setError] = useState("");
  const cambiar = (hecho: boolean) =>
    marcar
      .mutateAsync({ id: p.id, revision: p.revision, hecho })
      .catch((e: unknown) => setError(mensajeDeError(e)));
  return (
    <li className={p.hecho ? propio.hecho : undefined}>
      <label className={propio.tilde}>
        <input
          type="checkbox"
          checked={p.hecho !== null}
          onChange={(e) => void cambiar(e.target.checked)}
          disabled={marcar.isPending}
        />
        <span>{p.texto}</span>
      </label>
      <span className={estilos.suave}>
        {[
          p.responsable,
          p.hecho
            ? `resuelto el ${fechaCorta(p.hecho.el)} por ${p.hecho.por}`
            : p.vence_el && `para el ${fechaCorta(p.vence_el)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {p.atrasado && (
        <span className={comun.chip} data-estado="atrasada">
          Atrasado
        </span>
      )}
      <button
        type="button"
        className={propio.enlaceBoton}
        onClick={() => void borrar.mutateAsync(p.id).catch((e: unknown) => setError(mensajeDeError(e)))}
        aria-label={`Borrar el pendiente «${p.texto}»`}
      >
        Borrar
      </button>
      {error && (
        <p className={estilos.error} role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
