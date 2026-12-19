import {
  ETIQUETA_ESTADO_CONTRATO,
  ETIQUETA_INDICE_ALQUILER,
  ETIQUETA_MEDIO_COBRO,
  ETIQUETA_REGIMEN,
  MEDIOS_COBRO,
  type DetalleContrato,
  type MedioCobro,
  type Parte,
} from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import {
  useBorrarCobroAlquiler,
  useBorrarContrato,
  useContrato,
  useRegistrarCobroAlquiler,
  useRescindirContrato,
} from "../../datos/alquileres";
import { mensajeDeError } from "../../datos/api";
import alq from "../alquileres/Alquileres.module.css";
import { ListaAvisos } from "../alquileres/ListaAvisos";
import { ETIQUETA_ESTADO_MES, montoTexto, nombreDelMes } from "../alquileres/presentacion";
import { numero } from "../formularioPropiedad";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const coeficiente = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const valorIndice = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });
const MES_CORTO = new Intl.DateTimeFormat("es-AR", { month: "short", year: "numeric", timeZone: "UTC" });
const mesCorto = (periodo: string) => MES_CORTO.format(new Date(`${periodo}-01T00:00:00Z`));

export function Contrato() {
  const id = Number(useParams().id);
  const { data, isPending, error } = useContrato(Number.isInteger(id) && id > 0 ? id : null);
  if (isPending) return <p role="status">Cargando…</p>;
  if (!data) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/alquileres">Volver al listado</Link>
      </p>
    );
  }
  const c = data.contrato.datos;
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{c.inmueble}</h1>
          <p>
            <span className={alq.chip} data-estado={data.estado}>
              {ETIQUETA_ESTADO_CONTRATO[data.estado]}
            </span>{" "}
            Alquiler actual: <strong>{montoTexto(data.monto_actual, c.moneda)}</strong>
            {data.proximo_ajuste && <> · próximo ajuste el {fechaCorta(data.proximo_ajuste.desde)}</>}
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to="/panel/alquileres" variante="secundario">
            Volver
          </BotonLink>
          <BotonLink to={`/panel/alquileres/${data.contrato.id}/editar`} variante="secundario">
            Editar
          </BotonLink>
        </div>
      </div>
      <div className={propio.grilla}>
        <div className={propio.columna}>
          {data.avisos.length > 0 && (
            <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-avisos">
              <h2 id="titulo-avisos">Avisos</h2>
              <ListaAvisos avisos={data.avisos} conInmueble={false} />
            </section>
          )}
          <CuadroDeAjustes detalle={data} />
          <Cobros detalle={data} />
        </div>
        <div className={propio.columna}>
          <Datos detalle={data} />
          {!data.contrato.rescision && <Rescindir detalle={data} />}
        </div>
      </div>
    </>
  );
}

function CuadroDeAjustes({ detalle }: { detalle: DetalleContrato }) {
  const { moneda, ajuste } = detalle.contrato.datos;
  // Solo el primer tramo sin calcular dice qué índice falta: los siguientes dependen de ese.
  const primeraFalta = detalle.tramos.find((t) => t.falta)?.numero;
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-ajustes">
      <h2 id="titulo-ajustes">Cuadro de ajustes</h2>
      {ajuste.indice === "ninguno" ? (
        <p className={estilos.suave}>Este contrato no se ajusta: el alquiler es el mismo todo el plazo.</p>
      ) : (
        <Tabla titulo="Tramos del contrato">
          <thead>
            <tr>
              <th>Desde</th>
              <th>Hasta</th>
              <th>Índice</th>
              <th>Coeficiente</th>
              <th>Alquiler</th>
            </tr>
          </thead>
          <tbody>
            {detalle.tramos.map((t) => (
              <tr key={t.numero}>
                <td>{fechaCorta(t.desde)}</td>
                <td>{fechaCorta(t.hasta)}</td>
                <td>
                  {t.numero === 0 ? (
                    "Inicial"
                  ) : t.indices ? (
                    <>
                      {valorIndice.format(t.indices.desde.valor)} →{" "}
                      {valorIndice.format(t.indices.hasta.valor)}
                      <div className={estilos.suave}>
                        {mesCorto(t.indices.desde.periodo)} → {mesCorto(t.indices.hasta.periodo)}
                      </div>
                    </>
                  ) : t.falta && t.numero === primeraFalta ? (
                    <span className={alq.falta}>
                      Falta el {t.falta.serie} de {nombreDelMes(t.falta.periodo)}
                    </span>
                  ) : ajuste.indice === "fijo" ? (
                    `+${ajuste.porcentaje} %`
                  ) : (
                    <span className={estilos.suave}>Después del anterior</span>
                  )}
                </td>
                <td className={estilos.numero}>{t.coeficiente ? coeficiente.format(t.coeficiente) : "—"}</td>
                <td className={estilos.numero}>{montoTexto(t.monto, moneda)}</td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </section>
  );
}

function Cobros({ detalle }: { detalle: DetalleContrato }) {
  const id = detalle.contrato.id;
  const moneda = detalle.contrato.datos.moneda;
  const registrar = useRegistrarCobroAlquiler(id);
  const borrar = useBorrarCobroAlquiler();
  const hoy = hoyEnArgentina();
  const sinCobrar = detalle.meses.filter((m) => !m.cobro && m.vence_el.slice(0, 7) <= hoy.slice(0, 7));
  const [periodo, setPeriodo] = useState(sinCobrar[0]?.periodo ?? "");
  const elegido = detalle.meses.find((m) => m.periodo === periodo);
  const [monto, setMonto] = useState(elegido?.monto ? String(elegido.monto) : "");
  const [fecha, setFecha] = useState(hoy);
  const [medio, setMedio] = useState<MedioCobro>("transferencia");
  const [mensaje, setMensaje] = useState("");
  // Solo los meses hasta hoy y los que ya tienen cobro: el resto del contrato se ve en el cuadro.
  const visibles = detalle.meses
    .filter((m) => m.cobro || m.vence_el.slice(0, 7) <= hoy.slice(0, 7))
    .reverse();

  function elegir(p: string) {
    setPeriodo(p);
    const m = detalle.meses.find((x) => x.periodo === p);
    setMonto(m?.monto ? String(m.monto) : "");
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = numero(monto);
    if (!periodo || !n || Number.isNaN(n) || n <= 0) return setMensaje("Elegí el mes y escribí el monto.");
    setMensaje("");
    registrar.mutate(
      { periodo, fecha, monto: n, medio, nota: null },
      {
        onSuccess: (d) => {
          const siguiente = d.meses.find((m) => !m.cobro && m.vence_el.slice(0, 7) <= hoy.slice(0, 7));
          elegir(siguiente?.periodo ?? "");
        },
        onError: (err) => setMensaje(mensajeDeError(err)),
      },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-cobros">
      <h2 id="titulo-cobros">Cobros</h2>
      {sinCobrar.length > 0 && (
        <form onSubmit={enviar} noValidate className={alq.cobro} aria-label="Registrar cobro">
          <CampoSelect etiqueta="Mes" value={periodo} onChange={(e) => elegir(e.target.value)}>
            {sinCobrar.map((m) => (
              <option key={m.periodo} value={m.periodo}>
                {nombreDelMes(m.periodo)}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Monto cobrado"
            inputMode="decimal"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            error={mensaje || undefined}
          />
          <CampoTexto
            etiqueta="Fecha"
            type="date"
            max={hoy}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
          <CampoSelect
            etiqueta="Medio"
            value={medio}
            onChange={(e) => setMedio(e.target.value as MedioCobro)}
          >
            {MEDIOS_COBRO.map((m) => (
              <option key={m} value={m}>
                {ETIQUETA_MEDIO_COBRO[m]}
              </option>
            ))}
          </CampoSelect>
          <Boton type="submit" disabled={registrar.isPending}>
            {registrar.isPending ? "Guardando…" : "Registrar cobro"}
          </Boton>
        </form>
      )}
      {visibles.length === 0 ? (
        <p className={estilos.suave}>El contrato todavía no empezó.</p>
      ) : (
        <Tabla titulo="Meses del contrato">
          <thead>
            <tr>
              <th>Mes</th>
              <th>Vence</th>
              <th>Alquiler</th>
              <th>Estado</th>
              <th>Cobrado</th>
              <th>
                <span className="solo-lectores">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((m) => (
              <tr key={m.periodo}>
                <td>{nombreDelMes(m.periodo)}</td>
                <td>{fechaCorta(m.vence_el)}</td>
                <td className={estilos.numero}>{montoTexto(m.monto, moneda)}</td>
                <td>
                  <span className={alq.chip} data-estado={m.estado}>
                    {ETIQUETA_ESTADO_MES[m.estado]}
                  </span>
                </td>
                <td>
                  {m.cobro
                    ? `${montoTexto(m.cobro.monto, moneda)} el ${fechaCorta(m.cobro.fecha)} (${ETIQUETA_MEDIO_COBRO[m.cobro.medio]})`
                    : "—"}
                </td>
                <td>
                  {m.cobro && (
                    <Boton
                      variante="fantasma"
                      tamano="chico"
                      aria-label={`Borrar el cobro de ${nombreDelMes(m.periodo)}`}
                      disabled={borrar.isPending}
                      onClick={() => {
                        if (window.confirm(`¿Borrar el cobro de ${nombreDelMes(m.periodo)}?`)) {
                          borrar.mutate(m.cobro!.id);
                        }
                      }}
                    >
                      Borrar
                    </Boton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </section>
  );
}

function textoParte(p: Parte) {
  return [p.nombre, p.telefono, p.email].filter(Boolean).join(" · ");
}

function Datos({ detalle }: { detalle: DetalleContrato }) {
  const c = detalle.contrato.datos;
  const a = c.ajuste;
  const navegar = useNavigate();
  const borrar = useBorrarContrato(detalle.contrato.id);
  const [mensaje, setMensaje] = useState("");
  const ajuste =
    a.indice === "ninguno"
      ? "Sin ajuste"
      : a.indice === "fijo"
        ? `+${a.porcentaje} % cada ${a.frecuencia_meses} meses`
        : `${ETIQUETA_INDICE_ALQUILER[a.indice]} cada ${a.frecuencia_meses} meses` +
          (a.atraso_meses ? `, con ${a.atraso_meses} meses de atraso` : "");
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-datos">
      <h2 id="titulo-datos">Datos del contrato</h2>
      <dl className={propio.datos}>
        <div>
          <dt>Locatario</dt>
          <dd>{textoParte(c.locatario)}</dd>
        </div>
        <div>
          <dt>Locador</dt>
          <dd>{textoParte(c.locador)}</dd>
        </div>
        {c.garante && (
          <div>
            <dt>Garante</dt>
            <dd>{textoParte(c.garante)}</dd>
          </div>
        )}
        <div>
          <dt>Plazo</dt>
          <dd>
            {fechaCorta(c.inicio_el)} al {fechaCorta(c.fin_el)}
          </dd>
        </div>
        <div>
          <dt>Alquiler inicial</dt>
          <dd>{montoTexto(c.monto_inicial, c.moneda)}</dd>
        </div>
        <div>
          <dt>Vence el pago</dt>
          <dd>El {c.dia_de_pago} de cada mes</dd>
        </div>
        <div>
          <dt>Régimen</dt>
          <dd>{ETIQUETA_REGIMEN[c.regimen]}</dd>
        </div>
        <div>
          <dt>Ajuste</dt>
          <dd>{ajuste}</dd>
        </div>
        {detalle.contrato.rescision && (
          <div>
            <dt>Rescindido</dt>
            <dd>
              Desde el {fechaCorta(detalle.contrato.rescision.fecha)}: {detalle.contrato.rescision.motivo}
            </dd>
          </div>
        )}
      </dl>
      {c.notas && <p className={estilos.suave}>{c.notas}</p>}
      {!detalle.meses.some((m) => m.cobro) && (
        <div className={estilos.acciones}>
          <Boton
            variante="fantasma"
            tamano="chico"
            disabled={borrar.isPending}
            onClick={() => {
              if (!window.confirm("¿Borrar este contrato? Usalo solo si se cargó por error.")) return;
              borrar.mutate(undefined, {
                onSuccess: () => void navegar("/panel/alquileres", { replace: true }),
                onError: (err) => setMensaje(mensajeDeError(err)),
              });
            }}
          >
            Borrar contrato
          </Boton>
        </div>
      )}
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </section>
  );
}

function Rescindir({ detalle }: { detalle: DetalleContrato }) {
  const rescindir = useRescindirContrato(detalle.contrato.id);
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim()) return setMensaje("Escribí el motivo.");
    if (!window.confirm(`¿Rescindir el contrato desde el ${fechaCorta(fecha)}?`)) return;
    setMensaje("");
    rescindir.mutate(
      { revision: detalle.contrato.revision, fecha, motivo },
      { onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <details className={`${estilos.tarjeta} ${propio.seccion}`}>
      <summary>Rescindir el contrato</summary>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Rescindir el contrato">
        <p className={estilos.suave}>Desde esa fecha no se esperan más cobros ni ajustes.</p>
        <CampoTexto
          etiqueta="Desde el"
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
        />
        <CampoTexto
          etiqueta="Motivo"
          value={motivo}
          maxLength={300}
          onChange={(e) => setMotivo(e.target.value)}
          error={mensaje || undefined}
        />
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={rescindir.isPending}>
            {rescindir.isPending ? "Guardando…" : "Rescindir"}
          </Boton>
        </div>
      </form>
    </details>
  );
}
