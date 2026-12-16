import { contarPorEstado } from "@asociados/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Boton } from "../componentes/Boton";
import { FichaLote } from "../modulos/loteo/componentes/FichaLote";
import { Leyenda } from "../modulos/loteo/componentes/Leyenda";
import { Plano2D } from "../modulos/loteo/componentes/Plano2D";
import { TablaLotes } from "../modulos/loteo/componentes/TablaLotes";
import { VistaMapa3D } from "../modulos/loteo/componentes/VistaMapa3D";
import { useConfiguracion, useLoteo } from "../modulos/loteo/useLoteo";
import estilos from "./Loteos.module.css";

type Vista = "plano" | "3d";

export function Loteos() {
  const recurso = useLoteo();
  const config = useConfiguracion();
  const [vista, setVista] = useState<Vista>("plano");
  const [abierto3D, setAbierto3D] = useState(false); // una vez abierto queda montado (una sesión por visita)
  const [error3D, setError3D] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const [pedidoVerTodo, setPedidoVerTodo] = useState(0);
  const zonaMapa = useRef<HTMLDivElement>(null);

  const datos = recurso.estado === "listo" ? recurso.datos : null;
  const lotes = useMemo(() => datos?.features.map((f) => f.properties) ?? [], [datos]);
  const conteo = useMemo(() => contarPorEstado(lotes), [lotes]);
  const loteElegido = lotes.find((l) => l.id === elegido);

  useEffect(() => {
    const alTeclado = (e: KeyboardEvent) => e.key === "Escape" && setElegido(null);
    document.addEventListener("keydown", alTeclado);
    return () => document.removeEventListener("keydown", alTeclado);
  }, []);

  if (recurso.estado === "cargando") return <Estado texto="Cargando el loteo…" />;
  if (!datos) return <Estado texto="No pudimos cargar el loteo. Probá de nuevo en un rato." />;

  const clave = config?.googleMapsKey ?? "";
  const hay3D = clave !== "" && !error3D;

  function verEn3D() {
    setAbierto3D(true);
    setVista("3d");
  }
  function verTodo() {
    setElegido(null);
    setPedidoVerTodo((n) => n + 1);
  }
  function verLoteDesdeTabla(id: string) {
    setElegido(id);
    zonaMapa.current?.scrollIntoView({ block: "start" });
  }

  return (
    <>
      <section className={estilos.cabecera}>
        <div className="contenedor">
          <p className={estilos.antetitulo}>Loteos · {datos.loteo.localidad}</p>
          <h1 className={estilos.titulo}>{datos.loteo.nombre}</h1>
          <p className={estilos.bajada}>
            Elegí un lote para ver su superficie, el precio y consultarnos directamente por WhatsApp.
          </p>
        </div>
      </section>

      <section className="contenedor" aria-label="Mapa del loteo">
        <div className={estilos.barra}>
          {vista === "plano" ? (
            hay3D && (
              <Boton onClick={verEn3D} aria-describedby="nota-3d">
                Ver mapa 3D
              </Boton>
            )
          ) : (
            <Boton variante="secundario" onClick={() => setVista("plano")}>
              Ver plano
            </Boton>
          )}
          {vista === "plano" && hay3D && (
            <span id="nota-3d" className={estilos.nota}>
              Recorré el loteo sobre fotos 3D del terreno real.
            </span>
          )}
          {error3D && (
            <span className={estilos.nota} role="status">
              El mapa 3D no está disponible ahora. Te mostramos el plano.
            </span>
          )}
          {import.meta.env.DEV && clave === "" && (
            <span className={estilos.nota}>
              Desarrollo: para el mapa 3D falta la clave de Google en public/config.js (ver docs/MAPA-3D.md).
            </span>
          )}
        </div>

        <div ref={zonaMapa} className={estilos.mapa}>
          {vista === "plano" && <Plano2D lotes={datos.features} elegido={elegido} onElegir={setElegido} />}
          {abierto3D && hay3D && (
            <VistaMapa3D
              clave={clave}
              loteo={datos.loteo}
              lotes={datos.features}
              elegido={elegido}
              onElegir={setElegido}
              visible={vista === "3d"}
              pedidoVerTodo={pedidoVerTodo}
              onError={(error) => {
                if (import.meta.env.DEV) console.warn("Mapa 3D no disponible:", error);
                setError3D(true);
                setVista("plano");
              }}
            />
          )}
          <Leyenda conteo={conteo} onVerTodo={verTodo} />
          {loteElegido && (
            <FichaLote
              lote={loteElegido}
              nombreLoteo={datos.loteo.nombre}
              whatsapp={config?.whatsapp ?? ""}
              onCerrar={() => setElegido(null)}
            />
          )}
        </div>
      </section>

      <section className={`contenedor ${estilos.listado}`} aria-labelledby="titulo-lotes">
        <h2 id="titulo-lotes">Lotes</h2>
        <TablaLotes lotes={lotes} conteo={conteo} elegido={elegido} onVer={verLoteDesdeTabla} />
      </section>
    </>
  );
}

function Estado({ texto }: { texto: string }) {
  return (
    <section className="contenedor" style={{ paddingBlock: 80, minHeight: "50vh" }}>
      <p role="status">{texto}</p>
    </section>
  );
}
