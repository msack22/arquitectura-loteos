import { contarPorEstado } from "@asociados/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { Boton } from "../../../componentes/Boton";
import { ErrorApi } from "../../../datos/api";
import { useConfiguracion } from "../../../datos/configuracion";
import { registrarConsulta } from "../../../datos/registroConsultas";
import { useLoteo } from "../useLoteo";
import { FichaLote } from "./FichaLote";
import { Leyenda } from "./Leyenda";
import estilos from "./MapaLoteo.module.css";
import { Plano2D } from "./Plano2D";
import { TablaLotes } from "./TablaLotes";
import { VistaMapa3D } from "./VistaMapa3D";

type Vista = "plano" | "3d";

/** Plano 2D + mapa 3D + tabla de lotes de un loteo. Va dentro de la ficha de la propiedad. */
export function MapaLoteo({ propiedadId }: { propiedadId: number }) {
  const consulta = useLoteo(propiedadId);
  const config = useConfiguracion();
  const [vista, setVista] = useState<Vista>("plano");
  const [abierto3D, setAbierto3D] = useState(false); // una vez abierto queda montado (una sesión por visita)
  const [error3D, setError3D] = useState(false);
  const [elegido, setElegido] = useState<string | null>(null);
  const [pedidoVerTodo, setPedidoVerTodo] = useState(0);
  const zonaMapa = useRef<HTMLDivElement>(null);

  const datos = consulta.data;
  const lotes = useMemo(() => datos?.features.map((f) => f.properties) ?? [], [datos]);
  const conteo = useMemo(() => contarPorEstado(lotes), [lotes]);
  const loteElegido = lotes.find((l) => l.id === elegido);

  useEffect(() => {
    const alTeclado = (e: KeyboardEvent) => e.key === "Escape" && setElegido(null);
    document.addEventListener("keydown", alTeclado);
    return () => document.removeEventListener("keydown", alTeclado);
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

  function verTodo() {
    setElegido(null);
    setPedidoVerTodo((n) => n + 1);
  }
  function verLoteDesdeTabla(id: string) {
    setElegido(id);
    zonaMapa.current?.scrollIntoView({ block: "start" });
  }

  return (
    <div className={estilos.bloque}>
      <div className={estilos.barra}>
        {vista === "plano" ? (
          hay3D && (
            <>
              <Boton
                onClick={() => {
                  setAbierto3D(true);
                  setVista("3d");
                }}
                aria-describedby="nota-3d"
              >
                Ver mapa 3D
              </Boton>
              <span id="nota-3d" className={estilos.nota}>
                Recorré el loteo sobre fotos 3D del terreno real.
              </span>
            </>
          )
        ) : (
          <Boton variante="secundario" onClick={() => setVista("plano")}>
            Ver plano
          </Boton>
        )}
        {error3D && (
          <span className={estilos.nota} role="status">
            El mapa 3D no está disponible ahora. Te mostramos el plano.
          </span>
        )}
        {import.meta.env.DEV && config && clave === "" && (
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
            alConsultar={() =>
              registrarConsulta({ origen: "lote", propiedad_id: propiedadId, lote_id: loteElegido.id })
            }
            onCerrar={() => setElegido(null)}
          />
        )}
      </div>

      <h3 className={estilos.subtitulo}>Lotes</h3>
      <TablaLotes lotes={lotes} conteo={conteo} elegido={elegido} onVer={verLoteDesdeTabla} />
    </div>
  );
}
