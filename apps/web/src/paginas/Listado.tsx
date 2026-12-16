import {
  cantidadDeFiltros,
  filtrarPropiedades,
  filtrosAParametros,
  opcionesDeFiltro,
  paginar,
  parsearFiltros,
  type Filtros,
  type Operacion,
} from "@asociados/shared";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { CampoSelect } from "../componentes/Campo";
import { EncabezadoPagina } from "../componentes/EncabezadoPagina";
import { Paginacion } from "../componentes/Paginacion";
import { TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
import { usePropiedades } from "../datos/propiedades";
import { PanelFiltros } from "../modulos/propiedades/componentes/PanelFiltros";
import { propsTarjeta, SECCION_OPERACION } from "../modulos/propiedades/presentacion";
import estilos from "./Listado.module.css";

/** Listado de Venta, Alquileres o Loteos, con los filtros en la URL. */
export function Listado({ operacion }: { operacion: Operacion }) {
  const seccion = SECCION_OPERACION[operacion];
  const [parametros, setParametros] = useSearchParams();
  const filtros = useMemo(() => parsearFiltros(parametros), [parametros]);
  const { data: propiedades, isPending, isError } = usePropiedades();

  const opciones = useMemo(
    () => opcionesDeFiltro((propiedades ?? []).filter((p) => p.operacion === operacion)),
    [propiedades, operacion],
  );
  const resultado = useMemo(
    () => filtrarPropiedades(propiedades ?? [], operacion, filtros),
    [propiedades, operacion, filtros],
  );
  const pagina = paginar(resultado, filtros.pagina);

  const aplicar = (nuevos: Partial<Filtros>) =>
    setParametros(filtrosAParametros({ ...nuevos, orden: filtros.orden }));
  const hrefPagina = (n: number) => `${seccion.ruta}?${filtrosAParametros({ ...filtros, pagina: n })}`;

  return (
    <>
      <title>{`${seccion.titulo} | Estudios Asociados`}</title>
      <meta name="description" content={seccion.bajada} />
      <EncabezadoPagina
        titulo={seccion.titulo}
        antetitulo="Gualeguaychú y zona"
        bajada={seccion.bajada}
        foto={seccion.foto}
      />

      <div className={`contenedor ${estilos.cuerpo}`}>
        <PanelFiltros
          key={operacion}
          operacion={operacion}
          filtros={filtros}
          opciones={opciones}
          cantidad={cantidadDeFiltros(filtros)}
          onAplicar={aplicar}
        />

        <section aria-labelledby="titulo-resultados" className={estilos.resultados}>
          <div className={estilos.barra}>
            <h2 id="titulo-resultados" className={estilos.conteo} aria-live="polite">
              {isPending
                ? "Buscando…"
                : `${resultado.length} ${resultado.length === 1 ? "resultado" : "resultados"}`}
            </h2>
            <div className={estilos.orden}>
              <CampoSelect
                etiqueta="Ordenar por"
                value={filtros.orden}
                onChange={(e) =>
                  setParametros(
                    filtrosAParametros({ ...filtros, orden: e.target.value as Filtros["orden"], pagina: 1 }),
                  )
                }
              >
                <option value="recientes">Más recientes</option>
                <option value="precio_asc">Menor precio</option>
                <option value="precio_desc">Mayor precio</option>
              </CampoSelect>
            </div>
          </div>

          {isError && <p role="alert">No pudimos cargar las propiedades. Probá de nuevo en un rato.</p>}
          {!isPending && !isError && resultado.length === 0 && (
            <div className={estilos.vacio}>
              <p>No encontramos propiedades con esos filtros.</p>
              {cantidadDeFiltros(filtros) > 0 && (
                <button type="button" className={estilos.limpiar} onClick={() => aplicar({})}>
                  Limpiar filtros
                </button>
              )}
            </div>
          )}

          <div className={estilos.grilla}>
            {pagina.items.map((p) => (
              <TarjetaPropiedad key={p.id} {...propsTarjeta(p)} />
            ))}
          </div>
          <Paginacion pagina={pagina.pagina} paginas={pagina.paginas} href={hrefPagina} />
        </section>
      </div>
    </>
  );
}
