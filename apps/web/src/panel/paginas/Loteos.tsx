import { Link } from "react-router";
import { BotonLink } from "../../componentes/Boton";
import { usePropiedades } from "../../datos/propiedades";
import { ubicacionTexto } from "../../modulos/propiedades/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Loteos.module.css";

export function Loteos() {
  const { data, isPending } = usePropiedades();
  const loteos = (data ?? []).filter((p) => p.operacion === "loteo");
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Loteos y lotes</h1>
          <p>Cada loteo es una propiedad de tipo “Loteo”; acá se cargan su plano y sus lotes.</p>
        </div>
        <BotonLink to="/panel/propiedades/nueva" variante="secundario">
          Nuevo loteo
        </BotonLink>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : loteos.length === 0 ? (
        <p>Todavía no hay loteos. Creá una propiedad con operación “Loteo”.</p>
      ) : (
        <ul className={propio.lista}>
          {loteos.map((p) => (
            <li key={p.id} className={estilos.tarjeta}>
              <h2>
                <Link to={`/panel/loteos/${p.id}`} className={estilos.enlace}>
                  {p.titulo}
                </Link>
              </h2>
              <p className={estilos.suave}>{ubicacionTexto(p)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
