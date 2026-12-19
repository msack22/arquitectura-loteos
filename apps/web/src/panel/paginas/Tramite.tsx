import {
  ETIQUETA_ESTADO_TRAMITE,
  MONEDAS,
  textoDinero,
  TRANSICIONES_TRAMITE,
  urlArchivoObra,
  type EstadoTramite,
  type Moneda,
  type Requisito,
  type Tramite as TramiteDetalle,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useSubirArchivoObra } from "../../datos/obra";
import {
  useBorrarTramite,
  useCambiarEstadoTramite,
  useGuardarTramite,
  useTramite,
} from "../../datos/tramites";
import { numero } from "../formularioPropiedad";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import { textoAviso } from "../tramites/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const MAXIMO_DOCUMENTOS = 20;

/** Un trámite: estado con su historial, vencimiento, tasa, requisitos y documentos. */
export function Tramite() {
  const id = Number(useParams().id);
  const { data: t, isPending, error } = useTramite(id);
  // Qué revisión guardó el formulario de datos (el formulario se rearma con cada revisión nueva).
  const [guardadaEn, setGuardadaEn] = useState<number | null>(null);

  if (isPending) return <p role="status">Cargando…</p>;
  if (!t) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver a proyectos</Link>
      </p>
    );
  }
  const aviso = textoAviso(t);
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>
            {t.nombre}{" "}
            <span className={propio.chip} data-estado={t.estado}>
              {ETIQUETA_ESTADO_TRAMITE[t.estado]}
            </span>
          </h1>
          <p>
            {t.ente} · {t.municipio} ·{" "}
            <Link to={`/panel/proyectos/${t.proyecto.id}`} className={estilos.enlace}>
              {t.proyecto.nombre}
            </Link>
          </p>
        </div>
      </div>
      {aviso && (
        <p className={propio.avisoGrande} data-aviso={t.aviso} role="status">
          {aviso}. {t.aviso === "vencido" ? "Revisá si hay que renovarlo o reclamar." : "Faltan pocos días."}
        </p>
      )}
      {t.descripcion && <p className={estilos.suave}>{t.descripcion}</p>}
      <div className={propio.grilla}>
        <div className={propio.columna}>
          {/* key con la revisión: después de guardar, el formulario arranca de los datos nuevos. */}
          <Datos
            key={t.revision}
            tramite={t}
            guardado={guardadaEn === t.revision}
            alGuardar={setGuardadaEn}
          />
        </div>
        <Estado key={t.revision} tramite={t} />
      </div>
    </>
  );
}

function Estado({ tramite: t }: { tramite: TramiteDetalle }) {
  const cambiar = useCambiarEstadoTramite(t.proyecto.id, t.id);
  const borrar = useBorrarTramite(t.proyecto.id);
  const navegar = useNavigate();
  const opciones = TRANSICIONES_TRAMITE[t.estado];
  const [estado, setEstado] = useState<EstadoTramite>(opciones[0]!);
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [nota, setNota] = useState("");
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    cambiar.mutate(
      { revision: t.revision, estado, fecha, nota: nota || null },
      { onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  function quitar() {
    if (!window.confirm("¿Borrar este trámite? Solo se puede porque nunca se presentó.")) return;
    borrar.mutate(t.id, {
      onSuccess: () => void navegar(`/panel/proyectos/${t.proyecto.id}`),
      onError: (err) => setMensaje(mensajeDeError(err)),
    });
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-estado-tramite">
      <h2 id="titulo-estado-tramite">Estado</h2>
      <dl className={propio.datosTramite}>
        <div>
          <dt>Presentado</dt>
          <dd>{fechaCorta(t.presentado_el)}</dd>
        </div>
        <div>
          <dt>Resuelto</dt>
          <dd>{fechaCorta(t.resuelto_el)}</dd>
        </div>
        <div>
          <dt>Vence</dt>
          <dd>{fechaCorta(t.vence_el)}</dd>
        </div>
      </dl>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Cambio de estado">
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Pasar a"
            value={estado}
            onChange={(e) => setEstado(e.target.value as EstadoTramite)}
          >
            {opciones.map((o) => (
              <option key={o} value={o}>
                {ETIQUETA_ESTADO_TRAMITE[o]}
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
          etiqueta="Nota (opcional)"
          placeholder="Por ejemplo, qué observaron"
          value={nota}
          maxLength={500}
          onChange={(e) => setNota(e.target.value)}
        />
        {estado === "presentado" && !t.vence_el && t.vigencia_dias && (
          <p className={estilos.suave}>Al presentarlo se propone que venza a los {t.vigencia_dias} días.</p>
        )}
        <div className={estilos.acciones}>
          <Boton type="submit" disabled={cambiar.isPending}>
            Guardar el estado
          </Boton>
          {t.historial.length === 0 && (
            <Boton type="button" variante="fantasma" onClick={quitar} disabled={borrar.isPending}>
              Borrar el trámite
            </Boton>
          )}
        </div>
        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
      </form>
      <h3 className={propio.subtitulo}>Historial</h3>
      {t.historial.length === 0 ? (
        <p className={estilos.suave}>Creado por {t.creado_por}. Todavía no tuvo movimientos.</p>
      ) : (
        <ol className={propio.linea} aria-label="Historial del trámite">
          {[...t.historial].reverse().map((p, i) => (
            <li key={i} data-tipo="tramite">
              <span className={estilos.suave}>{fechaCorta(p.fecha)}</span>
              <strong>{ETIQUETA_ESTADO_TRAMITE[p.estado]}</strong>
              <p>
                {p.por}
                {p.nota && ` · ${p.nota}`}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Datos({
  tramite: t,
  guardado,
  alGuardar,
}: {
  tramite: TramiteDetalle;
  guardado: boolean;
  alGuardar: (revision: number) => void;
}) {
  const guardar = useGuardarTramite(t.proyecto.id, t.id);
  const subir = useSubirArchivoObra();
  const [expediente, setExpediente] = useState(t.expediente ?? "");
  const [venceEl, setVenceEl] = useState(t.vence_el ?? "");
  const [tasaMonto, setTasaMonto] = useState(t.tasa ? String(t.tasa.monto).replace(".", ",") : "");
  const [tasaMoneda, setTasaMoneda] = useState<Moneda>(t.tasa?.moneda ?? "ARS");
  const [tasaPagada, setTasaPagada] = useState(t.tasa_pagada_el ?? "");
  const [requisitos, setRequisitos] = useState<Requisito[]>(t.requisitos);
  const [nuevoRequisito, setNuevoRequisito] = useState("");
  const [documentos, setDocumentos] = useState(t.documentos);
  const [nota, setNota] = useState(t.nota ?? "");
  const [claveArchivo, setClaveArchivo] = useState(0);
  const [mensaje, setMensaje] = useState("");

  function agregarRequisito() {
    const texto = nuevoRequisito.trim();
    if (!texto) return;
    setRequisitos([...requisitos, { texto, listo: false }]);
    setNuevoRequisito("");
  }

  async function elegirArchivos(e: ChangeEvent<HTMLInputElement>) {
    const elegidos = [...(e.target.files ?? [])].slice(0, MAXIMO_DOCUMENTOS - documentos.length);
    setMensaje("");
    for (const archivo of elegidos) {
      try {
        const r = await subir.mutateAsync(archivo);
        setDocumentos((d) => [...d, r.archivo]);
      } catch (err) {
        setMensaje(mensajeDeError(err));
        break;
      }
    }
    setClaveArchivo((k) => k + 1);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    const monto = tasaMonto.trim() ? numero(tasaMonto) : null;
    if (monto === undefined || (monto !== null && monto <= 0))
      return setMensaje("Revisá el monto de la tasa.");
    guardar.mutate(
      {
        revision: t.revision,
        expediente: expediente || null,
        vence_el: venceEl || null,
        tasa: monto === null ? null : { moneda: tasaMoneda, monto },
        tasa_pagada_el: tasaPagada || null,
        requisitos,
        documentos,
        nota: nota || null,
      },
      { onSuccess: (r) => alGuardar(r.revision), onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Datos del trámite" className={propio.columna}>
      <section
        className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
        aria-labelledby="titulo-datos"
      >
        <h2 id="titulo-datos">Datos</h2>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="N.º de expediente"
            value={expediente}
            maxLength={80}
            onChange={(e) => setExpediente(e.target.value)}
          />
          <CampoTexto
            etiqueta="Vence el"
            type="date"
            value={venceEl}
            onChange={(e) => setVenceEl(e.target.value)}
            ayuda="Avisa 15 días antes."
          />
        </div>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Tasa"
            inputMode="decimal"
            placeholder="Sin tasa"
            value={tasaMonto}
            onChange={(e) => setTasaMonto(e.target.value)}
            ayuda={t.tasa ? `Cargada: ${textoDinero(t.tasa)}` : undefined}
          />
          <CampoSelect
            etiqueta="Moneda"
            value={tasaMoneda}
            onChange={(e) => setTasaMoneda(e.target.value as Moneda)}
          >
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m === "ARS" ? "Pesos" : "Dólares"}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Tasa pagada el"
            type="date"
            value={tasaPagada}
            max={hoyEnArgentina()}
            onChange={(e) => setTasaPagada(e.target.value)}
          />
        </div>
        <CampoAreaTexto
          etiqueta="Notas"
          value={nota}
          maxLength={1000}
          rows={3}
          onChange={(e) => setNota(e.target.value)}
        />
      </section>

      <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-requisitos">
        <h2 id="titulo-requisitos">Requisitos</h2>
        {requisitos.length === 0 ? (
          <p className={estilos.suave}>Sin requisitos cargados.</p>
        ) : (
          <ul className={propio.requisitos}>
            {requisitos.map((r, i) => (
              <li key={`${r.texto}-${i}`}>
                <label>
                  <input
                    type="checkbox"
                    checked={r.listo}
                    onChange={(e) =>
                      setRequisitos(
                        requisitos.map((x, j) => (j === i ? { ...x, listo: e.target.checked } : x)),
                      )
                    }
                  />
                  {r.texto}
                </label>
                <Boton
                  type="button"
                  variante="fantasma"
                  tamano="chico"
                  aria-label={`Quitar el requisito ${r.texto}`}
                  onClick={() => setRequisitos(requisitos.filter((_, j) => j !== i))}
                >
                  Quitar
                </Boton>
              </li>
            ))}
          </ul>
        )}
        <div className={propio.filaAgregar}>
          <CampoTexto
            etiqueta="Agregar un requisito"
            value={nuevoRequisito}
            maxLength={200}
            onChange={(e) => setNuevoRequisito(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                agregarRequisito();
              }
            }}
          />
          <Boton type="button" variante="secundario" onClick={agregarRequisito}>
            Agregar
          </Boton>
        </div>
      </section>

      <section
        className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
        aria-labelledby="titulo-docs"
      >
        <h2 id="titulo-docs">Documentos</h2>
        {documentos.length === 0 ? (
          <p className={estilos.suave}>Sin documentos.</p>
        ) : (
          <ul className={propio.listaSimple} aria-label="Documentos del trámite">
            {documentos.map((d, i) => (
              <li key={d}>
                <a href={urlArchivoObra(d)} target="_blank" rel="noreferrer" className={estilos.enlace}>
                  Documento {i + 1} ({d.split(".").pop()!.toUpperCase()})
                </a>
                <Boton
                  type="button"
                  variante="fantasma"
                  tamano="chico"
                  aria-label={`Quitar el documento ${i + 1}`}
                  onClick={() => setDocumentos(documentos.filter((x) => x !== d))}
                >
                  Quitar
                </Boton>
              </li>
            ))}
          </ul>
        )}
        <CampoTexto
          key={claveArchivo}
          etiqueta="Agregar documentos"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => void elegirArchivos(e)}
          disabled={documentos.length >= MAXIMO_DOCUMENTOS || subir.isPending}
          ayuda={subir.isPending ? "Subiendo…" : "PDF o fotos, hasta 10 MB cada uno. Son privados."}
        />
      </section>

      <div className={estilos.acciones}>
        <Boton type="submit" disabled={guardar.isPending || subir.isPending}>
          {guardar.isPending ? "Guardando…" : "Guardar los datos"}
        </Boton>
        {guardado && (
          <span className={estilos.suave} role="status">
            Guardado.
          </span>
        )}
      </div>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </form>
  );
}
