import {
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_OPERACION,
  ETIQUETA_SERVICIO,
  ETIQUETA_TIPO,
  idDeRuta,
  rutaPropiedad,
  similares,
  type Propiedad as TipoPropiedad,
} from "@asociados/shared";
import { Link, Navigate, useParams } from "react-router";
import { Galeria } from "../componentes/Galeria";
import { TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
import { usePropiedad } from "../datos/propiedades";
import { MapaLoteo } from "../modulos/loteo/componentes/MapaLoteo";
import { Consulta } from "../modulos/propiedades/componentes/Consulta";
import { MapaUbicacion } from "../modulos/propiedades/componentes/MapaUbicacion";
import {
  m2,
  precioTexto,
  propsTarjeta,
  SECCION_OPERACION,
  ubicacionTexto,
} from "../modulos/propiedades/presentacion";
import { NoEncontrada } from "./NoEncontrada";
import estilos from "./Propiedad.module.css";

export function Propiedad() {
  const { idSlug } = useParams();
  const id = idDeRuta(idSlug);
  const { propiedad, data: todas, isPending } = usePropiedad(id);

  if (isPending)
    return (
      <p className="contenedor" role="status" style={{ paddingBlock: 80 }}>
        Cargando…
      </p>
    );
  if (!propiedad) return <NoEncontrada />;
  // URLs viejas o con otro texto: se redirige a la dirección canónica.
  const canonica = rutaPropiedad(propiedad);
  if (`/propiedad/${idSlug}` !== canonica) return <Navigate to={canonica} replace />;

  const seccion = SECCION_OPERACION[propiedad.operacion];
  const otras = similares(todas ?? [], propiedad);
  const descripcion = propiedad.descripcion.split(/\n\s*\n/).filter((p) => p.trim());

  return (
    <article>
      <title>{`${propiedad.titulo} | Estudios Asociados`}</title>
      <meta name="description" content={descripcion[0]?.slice(0, 160) ?? propiedad.titulo} />

      <div className={`contenedor ${estilos.cabecera}`}>
        <nav aria-label="Ruta de navegación" className={estilos.migas}>
          <Link to="/">Inicio</Link> <span aria-hidden="true">/</span>{" "}
          <Link to={seccion.ruta}>{seccion.titulo}</Link>
        </nav>
        <ul className={estilos.chips} aria-label="Resumen">
          <li>{ETIQUETA_OPERACION[propiedad.operacion]}</li>
          <li>{ETIQUETA_TIPO[propiedad.tipo]}</li>
          <li className={estilos[propiedad.estado]}>{ETIQUETA_ESTADO_PROPIEDAD[propiedad.estado]}</li>
        </ul>
        <h1 className={estilos.titulo}>{propiedad.titulo}</h1>
        <p className={estilos.ubicacion}>{ubicacionTexto(propiedad)}</p>
      </div>

      <div className={`contenedor ${estilos.cuerpo}`}>
        <div className={estilos.principal}>
          <Galeria fotos={propiedad.fotos} titulo={propiedad.titulo} />

          <section aria-labelledby="titulo-descripcion">
            <h2 id="titulo-descripcion">Descripción</h2>
            {descripcion.map((parrafo, i) => (
              <p key={i} className={estilos.parrafo}>
                {parrafo}
              </p>
            ))}
          </section>

          <section aria-labelledby="titulo-datos">
            <h2 id="titulo-datos">Datos</h2>
            <Datos propiedad={propiedad} />
          </section>

          {propiedad.servicios.length > 0 && (
            <section aria-labelledby="titulo-servicios">
              <h2 id="titulo-servicios">Servicios</h2>
              <ul className={estilos.servicios}>
                {propiedad.servicios.map((s) => (
                  <li key={s}>{ETIQUETA_SERVICIO[s]}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className={estilos.lateral}>
          <Consulta propiedad={propiedad} precio={precioTexto(propiedad)} />
        </aside>
      </div>

      {propiedad.operacion === "loteo" && (
        <section className={`contenedor ${estilos.seccionAncha}`} aria-labelledby="titulo-plano">
          <h2 id="titulo-plano">Plano del loteo</h2>
          <p className={estilos.ayuda}>
            Elegí un lote para ver su superficie, el precio y consultarnos por WhatsApp.
          </p>
          <MapaLoteo propiedadId={propiedad.id} />
        </section>
      )}

      {propiedad.ubicacion && (
        <section className={`contenedor ${estilos.seccionAncha}`} aria-labelledby="titulo-ubicacion">
          <h2 id="titulo-ubicacion">Ubicación</h2>
          <MapaUbicacion
            lat={propiedad.ubicacion.lat}
            lon={propiedad.ubicacion.lon}
            titulo={propiedad.titulo}
          />
        </section>
      )}

      {otras.length > 0 && (
        <section
          className={`contenedor ${estilos.seccionAncha} ${estilos.otras}`}
          aria-labelledby="titulo-otras"
        >
          <h2 id="titulo-otras">Otras propiedades</h2>
          <div className={estilos.grilla}>
            {otras.map((p) => (
              <TarjetaPropiedad key={p.id} {...propsTarjeta(p)} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function Datos({ propiedad: p }: { propiedad: TipoPropiedad }) {
  const filas: [string, string | undefined][] = [
    ["Tipo", ETIQUETA_TIPO[p.tipo]],
    ["Operación", ETIQUETA_OPERACION[p.operacion]],
    ["Estado", ETIQUETA_ESTADO_PROPIEDAD[p.estado]],
    ["Barrio", p.barrio],
    ["Localidad", p.localidad],
    ["Dirección", p.direccion],
    ["Superficie del terreno", p.superficie_terreno_m2 ? m2(p.superficie_terreno_m2) : undefined],
    ["Superficie cubierta", p.superficie_cubierta_m2 ? m2(p.superficie_cubierta_m2) : undefined],
    ["Dormitorios", p.dormitorios?.toString()],
    ["Baños", p.banos?.toString()],
    ["Cochera", p.operacion === "loteo" ? undefined : p.cochera ? "Sí" : "No"],
  ];
  return (
    <dl className={estilos.datos}>
      {filas
        .filter((f): f is [string, string] => Boolean(f[1]))
        .map(([dt, dd]) => (
          <div key={dt}>
            <dt>{dt}</dt>
            <dd>{dd}</dd>
          </div>
        ))}
    </dl>
  );
}
