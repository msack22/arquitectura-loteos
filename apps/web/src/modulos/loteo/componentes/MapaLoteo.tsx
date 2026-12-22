import { contarPorEstado, type LoteMencionado } from "@asociados/shared";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ErrorApi } from "../../../datos/api";
import { EVENTO_LOTES_ASISTENTE } from "../../../datos/asistente";
import { useConfiguracion } from "../../../datos/configuracion";
import { registrarConsulta } from "../../../datos/registroConsultas";
import { useLoteo } from "../useLoteo";
import { FichaLote } from "./FichaLote";
import { Leyenda } from "./Leyenda";
import estilos from "./MapaLoteo.module.css";
import { Plano2D } from "./Plano2D";
import { TablaLotes } from "./TablaLotes";
import { VistaMapa3D } from "./VistaMapa3D";
import { IntroVideo, VideoSolo } from "./VideoEntrada";
import { VistaPanorama } from "./VistaPanorama";

type Vista = "plano" | "3d" | "video";
type EstadoIntro = "corriendo" | "saliendo" | "terminada";

const sinMovimiento = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Mapa 3D a pantalla ancha (con el plano 2D como alternativa) + tabla de lotes. Es la portada de la ficha de un
 * loteo: con clave de Google arranca en 3D; sin clave, o si el 3D falla, muestra el plano. Según lo elegido en el
 * panel, antes puede pasar un video de entrada (el 3D se prepara por detrás) o mostrarse solo el video.
 */
export function MapaLoteo({ propiedadId }: { propiedadId: number }) {
  const consulta = useLoteo(propiedadId);
  const config = useConfiguracion();
  const [eleccion, setEleccion] = useState<Vista | null>(null); // null: la vista por defecto
  const [error3D, setError3D] = useState(false);
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const [elegido, setElegidoCrudo] = useState<string | null>(null);
  const [desdeLote, setDesdeLote] = useState<string | null>(null);
  const [panorama, setPanorama] = useState<string | null>(null);
  const [pedidoVerTodo, setPedidoVerTodo] = useState(0);
  const [intro, setIntro] = useState<EstadoIntro>("corriendo");
  const [visto3D, setVisto3D] = useState(false);
  const [reducido] = useState(sinMovimiento);
  const zonaMapa = useRef<HTMLDivElement>(null);

  const datos = consulta.data;
  const lotes = useMemo(() => datos?.features.map((f) => f.properties) ?? [], [datos]);
  const conteo = useMemo(() => contarPorEstado(lotes), [lotes]);
  const lotesIds = useMemo(() => new Set(lotes.map((l) => l.id)), [lotes]);
  const loteElegido = lotes.find((l) => l.id === elegido);

  /** Elegir otro lote (o ninguno) sale de "Ver desde el lote". */
  function setElegido(id: string | null) {
    setDesdeLote(null);
    setElegidoCrudo(id);
  }
  const alEscape = useEffectEvent(() => {
    if (desdeLote) setDesdeLote(null);
    else setElegido(null);
  });

  useEffect(() => {
    const alTeclado = (e: KeyboardEvent) => e.key === "Escape" && alEscape();
    const alCambiarPantalla = () => setPantallaCompleta(document.fullscreenElement === zonaMapa.current);
    document.addEventListener("keydown", alTeclado);
    document.addEventListener("fullscreenchange", alCambiarPantalla);
    return () => {
      document.removeEventListener("keydown", alTeclado);
      document.removeEventListener("fullscreenchange", alCambiarPantalla);
    };
  }, []);

  // El asistente nombró lotes de este loteo: elegir el primero (sin abrir el 3D ni cambiar de vista).
  const alLotesDelAsistente = useEffectEvent((lotes: LoteMencionado[]) => {
    const primero = lotes.find((l) => l.propiedad_id === propiedadId && lotesIds.has(l.lote_id));
    if (primero) setElegido(primero.lote_id);
  });
  useEffect(() => {
    const alEvento = (e: Event) => alLotesDelAsistente((e as CustomEvent<LoteMencionado[]>).detail ?? []);
    window.addEventListener(EVENTO_LOTES_ASISTENTE, alEvento);
    return () => window.removeEventListener(EVENTO_LOTES_ASISTENTE, alEvento);
  }, []);

  if (consulta.isPending) return <p role="status">Cargando el plano del loteo…</p>;
  if (!datos) {
    const sinPlano = consulta.error instanceof ErrorApi && consulta.error.status === 404;
    return (
      <p role="status">
        {sinPlano
          ? "Estamos preparando el plano de este loteo. Consultanos por los lotes disponibles."
          : "No pudimos cargar el plano del loteo. Probá de nuevo en un rato."}
      </p>
    );
  }

  const clave = config?.googleMapsKey ?? "";
  const hay3D = clave !== "" && !error3D;
  const { modo, video } = datos.loteo.presentacion;
  const mapaBase: Vista = hay3D ? "3d" : "plano";
  const pedida: Vista = eleccion ?? (video && modo === "video" ? "video" : mapaBase);
  const vista: Vista = (pedida === "3d" && !hay3D) || (pedida === "video" && !video) ? mapaBase : pedida;
  // Video de entrada encima del mapa: solo la primera vez, si nadie eligió otra vista y sin movimiento reducido.
  const introActiva =
    video !== null && modo === "video_y_mapa" && !reducido && eleccion === null && intro !== "terminada";
  // El 3D se crea una sola vez por visita (cada creación es una sesión de Google) y después solo se oculta.
  if (vista === "3d" && !visto3D) setVisto3D(true);
  const abierto3D = hay3D && (vista === "3d" || visto3D);
  const sobreFoto = vista !== "plano" || introActiva;
  const panoramas = datos.loteo.panoramas;
  const puedePantallaCompleta = typeof document !== "undefined" && document.fullscreenEnabled === true;

  function terminarIntro() {
    setIntro("terminada");
  }
  function verTodo() {
    setElegido(null);
    setPedidoVerTodo((n) => n + 1);
  }
  function verLoteDesdeTabla(id: string) {
    setElegido(id);
    zonaMapa.current?.scrollIntoView({ block: "start" });
  }
  function alternarPantallaCompleta() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void zonaMapa.current?.requestFullscreen();
  }

  return (
    <div className={estilos.bloque}>
      <div ref={zonaMapa} className={`${estilos.mapa} ${pantallaCompleta ? estilos.completa : ""}`}>
        <div className={`${estilos.superior} ${sobreFoto ? estilos.sobreFoto : ""}`}>
          <div className={estilos.rotulo}>
            <p className={estilos.nombre}>{datos.loteo.nombre}</p>
            <p className={estilos.lugar}>
              {datos.loteo.localidad} · {conteo.disponible} lotes disponibles
            </p>
          </div>
          <div className={estilos.controles}>
            {(hay3D || video) && (
              <div className={estilos.selector} role="group" aria-label="Vista del loteo">
                {video && (
                  <button
                    type="button"
                    aria-pressed={vista === "video" || introActiva}
                    onClick={() => {
                      setDesdeLote(null);
                      setEleccion("video");
                    }}
                  >
                    Video
                  </button>
                )}
                {hay3D && (
                  <button
                    type="button"
                    aria-pressed={vista === "3d" && !introActiva}
                    onClick={() => setEleccion("3d")}
                  >
                    3D
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={vista === "plano" && !introActiva}
                  onClick={() => {
                    setDesdeLote(null);
                    setEleccion("plano");
                  }}
                >
                  Plano
                </button>
              </div>
            )}
            {panoramas.length > 0 && (
              <button
                type="button"
                className={estilos.completar}
                onClick={() => setPanorama(panoramas[0]!.id)}
              >
                Fotos 360°
              </button>
            )}
            {puedePantallaCompleta && (
              <button type="button" className={estilos.completar} onClick={alternarPantallaCompleta}>
                {pantallaCompleta ? "Salir de pantalla completa" : "Pantalla completa"}
              </button>
            )}
          </div>
        </div>

        {vista === "plano" && (
          <Plano2D
            lotes={datos.features}
            calles={datos.loteo.calles}
            creditoCalles={datos.loteo.credito_calles}
            elegido={elegido}
            onElegir={setElegido}
          />
        )}
        {abierto3D && (
          <VistaMapa3D
            clave={clave}
            loteo={datos.loteo}
            lotes={datos.features}
            elegido={elegido}
            onElegir={setElegido}
            visible={vista === "3d"}
            arrancar={!introActiva || intro === "saliendo"}
            pedidoVerTodo={pedidoVerTodo}
            desdeLote={desdeLote}
            onElegirPanorama={setPanorama}
            onError={(error) => {
              if (import.meta.env.DEV) console.warn("Mapa 3D no disponible:", error);
              setError3D(true);
            }}
          />
        )}
        {vista === "video" && video && (
          <VideoSolo
            src={video}
            reducido={reducido}
            onExplorar3D={hay3D ? () => setEleccion("3d") : undefined}
            onVerPlano={() => setEleccion("plano")}
          />
        )}
        {introActiva && video && (
          <IntroVideo src={video} onSalir={() => setIntro("saliendo")} onOculto={terminarIntro} />
        )}
        {!desdeLote && vista !== "video" && !introActiva && <Leyenda conteo={conteo} onVerTodo={verTodo} />}
        {desdeLote && (
          <div className={estilos.desdeLote} role="status">
            <span>
              Vista desde el lote <strong>{desdeLote}</strong>. Arrastrá para mirar alrededor.
            </span>
            <button type="button" onClick={() => setDesdeLote(null)}>
              Volver al loteo
            </button>
          </div>
        )}
        {loteElegido && !desdeLote && vista !== "video" && (
          <FichaLote
            lote={loteElegido}
            nombreLoteo={datos.loteo.nombre}
            whatsapp={config?.whatsapp ?? ""}
            alConsultar={() =>
              registrarConsulta({ origen: "lote", propiedad_id: propiedadId, lote_id: loteElegido.id })
            }
            onVerDesdeLote={vista === "3d" ? () => setDesdeLote(loteElegido.id) : undefined}
            onCerrar={() => setElegido(null)}
          />
        )}
        {panorama && (
          <VistaPanorama panoramas={panoramas} inicial={panorama} onCerrar={() => setPanorama(null)} />
        )}
      </div>

      {(error3D || (import.meta.env.DEV && config && clave === "")) && (
        <p className={`contenedor ${estilos.nota}`} role="status">
          {error3D
            ? "El mapa 3D no está disponible ahora. Te mostramos el plano."
            : "Desarrollo: para el mapa 3D falta la clave de Google en public/config.js (ver docs/MAPA-3D.md)."}
        </p>
      )}

      <details className={`contenedor ${estilos.lista}`}>
        <summary>Ver la lista de los {lotes.length} lotes</summary>
        <TablaLotes lotes={lotes} conteo={conteo} elegido={elegido} onVer={verLoteDesdeTabla} />
      </details>
    </div>
  );
}
