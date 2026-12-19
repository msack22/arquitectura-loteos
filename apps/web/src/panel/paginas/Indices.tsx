import { ETIQUETA_SERIE, ROLES_ARQUITECTURA, seriesQueCarga, type SerieIndice } from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Boton } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import {
  useBorrarIndice,
  useBorrarTipoCambio,
  useGuardarIndice,
  useGuardarTipoCambio,
  useIndices,
} from "../../datos/presupuestos";
import { useSesion } from "../../datos/sesion";
import { numero } from "../formularioPropiedad";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const formato = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });

/** El mes anterior al actual (AAAA-MM): los índices se publican con atraso. */
function mesAnterior() {
  const [a, m] = hoyEnArgentina().split("-").map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

/** Qué es cada serie y cómo se carga. */
const AYUDA_SERIE: Record<SerieIndice, string> = {
  ICC: "Nivel general del costo de la construcción del INDEC. Lo usan los presupuestos.",
  CAC: "Índice de la Cámara Argentina de la Construcción. Lo usan los presupuestos.",
  IPC: "Nivel general del IPC del INDEC (base diciembre 2016 = 100). Lo usan los alquileres.",
  ICL: "ICL del BCRA: se carga el valor del día 1 de cada mes. Lo usan los alquileres.",
};

/**
 * Índices por mes (ICC y CAC para presupuestos; IPC e ICL para alquileres) y tipo de cambio. Cada rol ve y carga
 * las series que usa; el tipo de cambio es de arquitectura.
 */
export function Indices() {
  const { data, isPending, error } = useIndices();
  const rol = useSesion().data?.usuario.rol;
  const series = rol ? seriesQueCarga(rol) : [];
  const conTipoCambio = !!rol && ROLES_ARQUITECTURA.includes(rol);
  if (isPending) return <p role="status">Cargando…</p>;
  if (!data) return <p className={estilos.error}>{mensajeDeError(error)}</p>;
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{conTipoCambio ? "Índices y tipo de cambio" : "Índices"}</h1>
          <p>
            Con estos valores se calculan las actualizaciones
            {conTipoCambio ? " de los presupuestos, el paso de pesos a dólares" : ""}
            {series.includes("IPC") ? " y los ajustes de los alquileres" : ""}.
          </p>
        </div>
      </div>
      <div className={propio.grilla}>
        {series.length > 0 && <ValoresIndice series={series} valores={data.valores} />}
        {conTipoCambio && <TiposDeCambio tipos={data.tipos_cambio} />}
      </div>
    </>
  );
}

function ValoresIndice({
  series,
  valores: todos,
}: {
  series: SerieIndice[];
  valores: { serie: SerieIndice; periodo: string; valor: number }[];
}) {
  const guardar = useGuardarIndice();
  const borrar = useBorrarIndice();
  const [serie, setSerie] = useState<SerieIndice>(series[0]!);
  const valores = todos.filter((v) => v.serie === serie);
  const [periodo, setPeriodo] = useState(mesAnterior());
  const [valor, setValor] = useState("");
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = numero(valor);
    if (!periodo || !n || Number.isNaN(n) || n <= 0) return setMensaje("Elegí el mes y escribí el valor.");
    setMensaje("");
    guardar.mutate(
      { serie, periodo, valor: n },
      { onSuccess: () => setValor(""), onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-indices">
      <h2 id="titulo-indices">Valores por mes</h2>
      <p className={estilos.suave}>{AYUDA_SERIE[serie]} Si el mes ya está cargado, se corrige.</p>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Cargar índice">
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Índice"
            value={serie}
            onChange={(e) => setSerie(e.target.value as SerieIndice)}
          >
            {series.map((s) => (
              <option key={s} value={s}>
                {ETIQUETA_SERIE[s]}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Mes"
            type="month"
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
          />
          <CampoTexto
            etiqueta="Valor"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            error={mensaje || undefined}
          />
        </div>
        <div className={estilos.acciones}>
          <Boton type="submit" disabled={guardar.isPending}>
            {guardar.isPending ? "Guardando…" : "Guardar valor"}
          </Boton>
        </div>
      </form>
      {valores.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay valores de {serie} cargados.</p>
      ) : (
        <Tabla titulo={`Valores de ${serie} cargados`}>
          <thead>
            <tr>
              <th>Índice</th>
              <th>Mes</th>
              <th>Valor</th>
              <th>
                <span className="solo-lectores">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...valores].reverse().map((v) => (
              <tr key={`${v.serie}-${v.periodo}`}>
                <td>{v.serie}</td>
                <td>{v.periodo}</td>
                <td className={estilos.numero}>{formato.format(v.valor)}</td>
                <td>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    aria-label={`Borrar ${v.serie} de ${v.periodo}`}
                    disabled={borrar.isPending}
                    onClick={() => borrar.mutate({ serie: v.serie, periodo: v.periodo })}
                  >
                    Borrar
                  </Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </section>
  );
}

function TiposDeCambio({ tipos }: { tipos: { fecha: string; ars_por_usd: number }[] }) {
  const guardar = useGuardarTipoCambio();
  const borrar = useBorrarTipoCambio();
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [valor, setValor] = useState("");
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = numero(valor);
    if (!fecha || !n || Number.isNaN(n) || n <= 0) return setMensaje("Elegí la fecha y escribí el valor.");
    setMensaje("");
    guardar.mutate(
      { fecha, ars_por_usd: n },
      { onSuccess: () => setValor(""), onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-tipo-cambio">
      <h2 id="titulo-tipo-cambio">Tipo de cambio</h2>
      <p className={estilos.suave}>
        Pesos por cada dólar, con la fecha. Los presupuestos usan el último cargado.
      </p>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Cargar tipo de cambio">
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Fecha"
            type="date"
            value={fecha}
            max={hoyEnArgentina()}
            onChange={(e) => setFecha(e.target.value)}
          />
          <CampoTexto
            etiqueta="$ por dólar"
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            error={mensaje || undefined}
          />
        </div>
        <div className={estilos.acciones}>
          <Boton type="submit" disabled={guardar.isPending}>
            {guardar.isPending ? "Guardando…" : "Guardar tipo de cambio"}
          </Boton>
        </div>
      </form>
      {tipos.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay tipos de cambio cargados.</p>
      ) : (
        <Tabla titulo="Tipos de cambio cargados">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>$ por dólar</th>
              <th>
                <span className="solo-lectores">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {[...tipos].reverse().map((t) => (
              <tr key={t.fecha}>
                <td>{fechaCorta(t.fecha)}</td>
                <td className={estilos.numero}>{formato.format(t.ars_por_usd)}</td>
                <td>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    aria-label={`Borrar el tipo de cambio del ${fechaCorta(t.fecha)}`}
                    disabled={borrar.isPending}
                    onClick={() => borrar.mutate(t.fecha)}
                  >
                    Borrar
                  </Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </section>
  );
}
