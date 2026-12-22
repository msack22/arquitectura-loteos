import {
  CAMPOS_HISTORIAL,
  contarPorEstado,
  ESTADOS_LOTE,
  ETIQUETA_ESTADO_LOTE,
  ETIQUETA_MODO_PRESENTACION,
  MODOS_PRESENTACION,
  LoteoGeoJSONSchema,
  rutaPropiedad,
  type CambioLote,
  type EstadoLote,
  type LotePanel,
  type ModoPresentacion,
  type PresentacionLoteo,
  type RegistroHistorial,
} from "@asociados/shared";
import { Fragment, useRef, useState, type ChangeEvent } from "react";
import { Link, useParams } from "react-router";
import { Boton } from "../../componentes/Boton";
import { ChipEstado } from "../../componentes/ChipEstado";
import { Tabla } from "../../componentes/Tabla";
import { ErrorApi, mensajeDeError } from "../../datos/api";
import {
  useCambiarLote,
  useGuardarPresentacion,
  useHistorialLote,
  useImportarPlano,
  useLoteoPanel,
  useSubirVideo,
} from "../../datos/panel";
import { usePropiedad } from "../../datos/propiedades";
import { formatearPrecio, formatearSuperficie } from "../../modulos/loteo/formato";
import { numero } from "../formularioPropiedad";
import estilos from "../Panel.module.css";
import propio from "./Loteo.module.css";

export function Loteo() {
  const id = Number(useParams().id);
  const { propiedad } = usePropiedad(id);
  const loteo = useLoteoPanel(id);
  const sinPlano = loteo.error instanceof ErrorApi && loteo.error.status === 404;

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{loteo.data?.loteo.nombre ?? propiedad?.titulo ?? "Loteo"}</h1>
          {propiedad && (
            <p>
              <Link to={`/panel/propiedades/${id}`} className={estilos.enlace}>
                Editar la ficha
              </Link>
              {" · "}
              <a href={rutaPropiedad(propiedad)} target="_blank" rel="noopener" className={estilos.enlace}>
                Ver en el sitio
              </a>
            </p>
          )}
        </div>
        <ImportarPlano propiedadId={id} hayPlano={!!loteo.data} />
      </div>

      {loteo.isPending ? (
        <p role="status">Cargando…</p>
      ) : sinPlano ? (
        <div className={estilos.tarjeta}>
          <p>
            Este loteo todavía no tiene plano. Importá el GeoJSON exportado de QGIS (pasos en docs/MAPA-3D.md
            del repositorio).
          </p>
        </div>
      ) : !loteo.data ? (
        <p className={estilos.error}>{mensajeDeError(loteo.error)}</p>
      ) : (
        <>
          <Resumen lotes={loteo.data.lotes} />
          <Presentacion
            key={JSON.stringify(loteo.data.loteo.presentacion)}
            propiedadId={id}
            actual={loteo.data.loteo.presentacion}
          />
          <Tabla titulo="Lotes">
            <thead>
              <tr>
                <th>Lote</th>
                <th className={estilos.numero}>Superficie</th>
                <th>Estado</th>
                <th>Reserva hasta</th>
                <th className={estilos.numero}>Precio (US$)</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loteo.data.lotes.map((l) => (
                <FilaLote
                  key={`${l.id}-${l.estado}-${l.precio_usd}-${l.reserva_vence_el}`}
                  propiedadId={id}
                  lote={l}
                />
              ))}
            </tbody>
          </Tabla>
        </>
      )}
    </>
  );
}

function Resumen({ lotes }: { lotes: LotePanel[] }) {
  const conteo = contarPorEstado(lotes);
  return (
    <ul className={propio.resumen} aria-label="Lotes por estado">
      {ESTADOS_LOTE.map((e) => (
        <li key={e} className={estilos.tarjeta}>
          <ChipEstado estado={e} />
          <strong>{conteo[e]}</strong>
        </li>
      ))}
    </ul>
  );
}

const enDias = (dias: number) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return d.toLocaleDateString("en-CA");
};

/** Una fila editable: estado, vencimiento de la reserva y precio; se guarda con un botón por fila. */
function FilaLote({ propiedadId, lote }: { propiedadId: number; lote: LotePanel }) {
  const [estado, setEstado] = useState<EstadoLote>(lote.estado);
  const [vence, setVence] = useState(lote.reserva_vence_el ?? "");
  const [precio, setPrecio] = useState(String(lote.precio_usd));
  const [verHistorial, setVerHistorial] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const cambiar = useCambiarLote(propiedadId);

  const precioNumero = numero(precio) ?? Number.NaN;
  const cambio: CambioLote = {};
  if (estado !== lote.estado) cambio.estado = estado;
  if (estado === "reservado" && vence !== (lote.reserva_vence_el ?? "")) cambio.reserva_vence_el = vence;
  if (Number.isFinite(precioNumero) && precioNumero !== lote.precio_usd) cambio.precio_usd = precioNumero;
  const hayCambios = Object.keys(cambio).length > 0;
  const precioInvalido = !Number.isFinite(precioNumero) || precioNumero < 0;

  function alCambiarEstado(e: ChangeEvent<HTMLSelectElement>) {
    const nuevo = e.target.value as EstadoLote;
    setEstado(nuevo);
    if (nuevo === "reservado" && !vence) setVence(enDias(15));
    setMensaje("");
  }

  function guardar() {
    setMensaje("");
    cambiar.mutate({ loteId: lote.id, cambio }, { onError: (err) => setMensaje(mensajeDeError(err)) });
  }

  const nombre = `Manzana ${lote.manzana}, lote ${lote.lote}`;
  return (
    <Fragment>
      <tr>
        <th scope="row">
          {nombre}
          <div className={estilos.suave}>{lote.id}</div>
        </th>
        <td className={estilos.numero}>{formatearSuperficie(lote.superficie_m2)}</td>
        <td>
          <select
            className={propio.control}
            value={estado}
            onChange={alCambiarEstado}
            aria-label={`Estado de ${nombre}`}
          >
            {ESTADOS_LOTE.map((e) => (
              <option key={e} value={e}>
                {ETIQUETA_ESTADO_LOTE[e]}
              </option>
            ))}
          </select>
        </td>
        <td>
          {estado === "reservado" ? (
            <input
              type="date"
              className={propio.control}
              value={vence}
              min={enDias(0)}
              max={enDias(180)}
              onChange={(e) => setVence(e.target.value)}
              aria-label={`Reserva de ${nombre} vence el`}
            />
          ) : (
            <span className={estilos.suave}>—</span>
          )}
        </td>
        <td className={estilos.numero}>
          <input
            className={`${propio.control} ${propio.precio}`}
            inputMode="decimal"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
            aria-label={`Precio de ${nombre} en dólares`}
            aria-invalid={precioInvalido || undefined}
          />
          <div className={estilos.suave}>{formatearPrecio(lote.precio_usd)}</div>
        </td>
        <td>
          <div className={estilos.acciones}>
            <Boton
              tamano="chico"
              onClick={guardar}
              disabled={!hayCambios || precioInvalido || cambiar.isPending}
            >
              {cambiar.isPending ? "Guardando…" : "Guardar"}
            </Boton>
            <Boton
              variante="fantasma"
              tamano="chico"
              aria-expanded={verHistorial}
              onClick={() => setVerHistorial((v) => !v)}
            >
              Historial
            </Boton>
          </div>
          {mensaje && (
            <p className={estilos.error} role="alert">
              {mensaje}
            </p>
          )}
        </td>
      </tr>
      {verHistorial && (
        <tr>
          <td colSpan={6} className={propio.historial}>
            <Historial propiedadId={propiedadId} loteId={lote.id} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

const NOMBRE_CAMPO: Record<(typeof CAMPOS_HISTORIAL)[number], string> = {
  estado: "Estado",
  precio_usd: "Precio",
  reserva_vence_el: "Reserva hasta",
};
const fechaHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function valorLegible(r: RegistroHistorial, v: string | null) {
  if (v === null) return "—";
  if (r.campo === "estado") return ETIQUETA_ESTADO_LOTE[v as EstadoLote] ?? v;
  if (r.campo === "precio_usd") return formatearPrecio(Number(v));
  return v.split("-").reverse().join("/");
}

function Historial({ propiedadId, loteId }: { propiedadId: number; loteId: string }) {
  const { data, isPending } = useHistorialLote(propiedadId, loteId);
  if (isPending) return <p role="status">Cargando historial…</p>;
  if (!data?.length) return <p className={estilos.suave}>Sin cambios registrados.</p>;
  return (
    <ul className={propio.listaHistorial}>
      {data.map((r, i) => (
        <li key={i}>
          <span className={estilos.suave}>{fechaHora.format(new Date(r.fecha))}</span> · {r.usuario}:{" "}
          {NOMBRE_CAMPO[r.campo]} {valorLegible(r, r.antes)} → <strong>{valorLegible(r, r.despues)}</strong>
        </li>
      ))}
    </ul>
  );
}

function ImportarPlano({ propiedadId, hayPlano }: { propiedadId: number; hayPlano: boolean }) {
  const importar = useImportarPlano(propiedadId);
  const entrada = useRef<HTMLInputElement>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  async function alElegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setMensaje(null);
    let datos: unknown;
    try {
      datos = JSON.parse(await archivo.text());
    } catch {
      setMensaje({ ok: false, texto: "El archivo no es un GeoJSON válido." });
      return;
    }
    const r = LoteoGeoJSONSchema.safeParse(datos);
    if (!r.success) {
      const issue = r.error.issues[0];
      setMensaje({
        ok: false,
        texto: `El GeoJSON no tiene el formato esperado (${issue?.path.join(".") || "general"}: ${issue?.message}). Ver docs/MAPA-3D.md.`,
      });
      return;
    }
    importar.mutate(r.data, {
      onSuccess: (res) =>
        setMensaje({
          ok: true,
          texto: `Plano importado: ${res.nuevos} lotes nuevos, ${res.actualizados} actualizados, ${res.borrados} borrados.`,
        }),
      onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }),
    });
  }

  return (
    <div className={propio.importar}>
      <Boton
        variante={hayPlano ? "secundario" : "primario"}
        onClick={() => entrada.current?.click()}
        disabled={importar.isPending}
      >
        {importar.isPending ? "Importando…" : hayPlano ? "Actualizar plano" : "Importar plano"}
      </Boton>
      <input
        ref={entrada}
        type="file"
        accept=".geojson,.json,application/geo+json,application/json"
        hidden
        onChange={(e) => void alElegir(e)}
      />
      <p className={estilos.suave}>GeoJSON de QGIS. Se conservan estado y precio de los lotes existentes.</p>
      {mensaje && (
        <p className={mensaje.ok ? estilos.exito : estilos.error} role="status">
          {mensaje.texto}
        </p>
      )}
    </div>
  );
}

const TAMANO_MAXIMO_VIDEO = 80 * 1024 * 1024;

/** Cómo se ve el mapa en la ficha pública: solo el 3D, un video de entrada antes, o solo el video. */
function Presentacion({ propiedadId, actual }: { propiedadId: number; actual: PresentacionLoteo }) {
  const [modo, setModo] = useState<ModoPresentacion>(actual.modo);
  const [video, setVideo] = useState<string | null>(actual.video);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const subir = useSubirVideo();
  const guardar = useGuardarPresentacion(propiedadId);
  const entrada = useRef<HTMLInputElement>(null);

  const hayCambios = modo !== actual.modo || video !== actual.video;
  const faltaVideo = modo !== "mapa" && video === null;

  function alElegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setMensaje(null);
    if (archivo.size > TAMANO_MAXIMO_VIDEO) {
      setMensaje({ ok: false, texto: "El video pesa más de 80 MB. Exportalo en 1080p o más corto." });
      return;
    }
    subir.mutate(archivo, {
      onSuccess: (r) => {
        setVideo(r.url);
        if (modo === "mapa") setModo("video_y_mapa");
        setMensaje({ ok: true, texto: "Video subido. Guardá para que se vea en el sitio." });
      },
      onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }),
    });
  }

  function alGuardar() {
    setMensaje(null);
    guardar.mutate(
      { modo, video },
      {
        onSuccess: () => setMensaje({ ok: true, texto: "Listo: el sitio ya muestra el loteo así." }),
        onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }),
      },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.presentacion}`} aria-labelledby="titulo-presentacion">
      <h2 id="titulo-presentacion">Cómo se ve el mapa en el sitio</h2>
      <fieldset className={propio.modos}>
        <legend className={estilos.suave}>Al abrir la ficha del loteo, el visitante ve:</legend>
        {MODOS_PRESENTACION.map((m) => (
          <label key={m}>
            <input
              type="radio"
              name="modo-presentacion"
              value={m}
              checked={modo === m}
              onChange={() => {
                setModo(m);
                setMensaje(null);
              }}
            />
            {ETIQUETA_MODO_PRESENTACION[m]}
          </label>
        ))}
      </fieldset>

      <div className={propio.video}>
        {video ? (
          <video src={video} controls muted playsInline preload="metadata" aria-label="Video de entrada" />
        ) : (
          <p className={estilos.suave}>Todavía no hay video de entrada.</p>
        )}
        <div>
          <Boton variante="secundario" onClick={() => entrada.current?.click()} disabled={subir.isPending}>
            {subir.isPending ? "Subiendo…" : video ? "Cambiar el video" : "Subir video"}
          </Boton>
          {video && (
            <Boton
              variante="fantasma"
              onClick={() => {
                setVideo(null);
                setModo("mapa");
                setMensaje(null);
              }}
            >
              Quitar el video
            </Boton>
          )}
          <input
            ref={entrada}
            type="file"
            accept="video/mp4,video/webm"
            hidden
            aria-label="Elegir video de entrada"
            onChange={alElegir}
          />
          <p className={estilos.suave}>
            MP4 (H.264) o WebM, hasta 80 MB. Ideal: 20 a 60 segundos en 1080p, sin sonido (se reproduce
            silenciado), terminando en una vista desde arriba del loteo para que el paso al mapa 3D sea suave.
            Puede ser de dron o hecho con Google Earth Studio (con su atribución visible).
          </p>
        </div>
      </div>

      <div className={estilos.acciones}>
        <Boton onClick={alGuardar} disabled={!hayCambios || faltaVideo || guardar.isPending}>
          {guardar.isPending ? "Guardando…" : "Guardar"}
        </Boton>
        {faltaVideo && <span className={estilos.suave}>Para mostrar un video, primero subilo.</span>}
      </div>
      {mensaje && (
        <p className={mensaje.ok ? estilos.exito : estilos.error} role="status">
          {mensaje.texto}
        </p>
      )}
    </section>
  );
}
