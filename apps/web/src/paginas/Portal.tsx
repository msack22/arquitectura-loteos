import {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ETAPA,
  ETIQUETA_TIPO_OBRA,
  TOKEN_PORTAL,
  textoDinero,
  urlFotoPortal,
  type PortalCliente,
} from "@asociados/shared";
import { useParams } from "react-router";
import { MarcaEstudio } from "../componentes/MarcaEstudio";
import { usePortal } from "../datos/portal";
import { diaDeInstante, fechaCorta, totalesTexto } from "../panel/proyectos/presentacion";
import estilos from "./Portal.module.css";

/**
 * Portal del cliente: lo que ve el dueño de la obra con su enlace privado. Solo lectura, sin cuenta. No se indexa
 * y no manda el enlace a otros sitios (referrer).
 */
export default function Portal() {
  const token = useParams().token ?? "";
  const portal = usePortal(token);
  const valido = TOKEN_PORTAL.test(token);

  return (
    <div className={estilos.pagina}>
      <title>{portal.data ? `${portal.data.proyecto.nombre} · Asociados` : "Tu obra · Asociados"}</title>
      <meta name="robots" content="noindex, nofollow" />
      <meta name="referrer" content="no-referrer" />
      <header className={estilos.cabecera}>
        <MarcaEstudio />
        <span className={estilos.etiqueta}>Seguimiento de tu obra</span>
      </header>
      <main className={estilos.contenido}>
        {valido && portal.isPending ? (
          <p role="status">Cargando…</p>
        ) : !valido || portal.error ? (
          <section className={estilos.aviso} role="alert">
            <h1>No pudimos abrir este enlace</h1>
            <p>Puede que esté mal copiado o que el estudio lo haya cambiado. Pedile uno nuevo al estudio.</p>
          </section>
        ) : (
          <Contenido portal={portal.data!} token={token} />
        )}
      </main>
    </div>
  );
}

function Contenido({ portal: p, token }: { portal: PortalCliente; token: string }) {
  const avance = p.certificados[0]?.avance_pct ?? null;
  return (
    <>
      <section className={estilos.titulo}>
        <h1>{p.proyecto.nombre}</h1>
        <p>
          {ETIQUETA_TIPO_OBRA[p.proyecto.tipo_obra]} · {p.proyecto.ubicacion}
        </p>
        <p className={estilos.suave}>
          {ETIQUETA_ESTADO_PROYECTO[p.proyecto.estado]}
          {p.proyecto.etapa_actual && ` · Etapa actual: ${ETIQUETA_ETAPA[p.proyecto.etapa_actual]}`}
        </p>
      </section>

      <section className={estilos.tarjeta} aria-labelledby="t-etapas">
        <h2 id="t-etapas">Etapas</h2>
        <ol className={estilos.etapas}>
          {p.etapas.map((e) => (
            <li key={e.clave} data-estado={e.estado}>
              <span className={estilos.punto} aria-hidden="true" />
              <div>
                <strong>{ETIQUETA_ETAPA[e.clave]}</strong>
                <span className={estilos.suave}>
                  {ETIQUETA_ESTADO_ETAPA[e.estado]}
                  {e.fin_el
                    ? ` el ${fechaCorta(e.fin_el)}`
                    : e.inicio_el
                      ? ` desde el ${fechaCorta(e.inicio_el)}`
                      : ""}
                  {!e.fin_el && e.fin_previsto_el && ` · previsto para el ${fechaCorta(e.fin_previsto_el)}`}
                </span>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {avance !== null && (
        <section className={estilos.tarjeta} aria-labelledby="t-avance">
          <h2 id="t-avance">Avance de obra</h2>
          <div className={estilos.barra}>
            <progress id="avance-obra" max={100} value={avance} aria-label="Avance de obra" />
            <span>{avance.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %</span>
          </div>
          <p className={estilos.suave}>Según el último certificado de avance.</p>
          <ul className={estilos.lista}>
            {p.certificados.map((c) => (
              <li key={`${c.presupuesto}-${c.numero}`}>
                <span>
                  Certificado n.º {c.numero} · {fechaCorta(c.fecha)}
                </span>
                <span>
                  {textoDinero({ monto: c.monto, moneda: c.moneda })} ·{" "}
                  {c.estado === "cobrado" ? "pagado" : "a pagar"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={estilos.tarjeta} aria-labelledby="t-visitas">
        <h2 id="t-visitas">Visitas a la obra</h2>
        {p.visitas.length === 0 ? (
          <p className={estilos.suave}>Todavía no hay visitas para mostrar.</p>
        ) : (
          <ul className={estilos.visitas}>
            {p.visitas.map((v) => (
              <li key={v.id}>
                <h3>{fechaCorta(v.fecha)}</h3>
                <p className={estilos.observaciones}>{v.observaciones}</p>
                {v.fotos.length > 0 && (
                  <ul className={estilos.fotos} aria-label={`Fotos del ${fechaCorta(v.fecha)}`}>
                    {v.fotos.map((f, i) => (
                      <li key={f.archivo}>
                        <a href={urlFotoPortal(token, f.archivo)} target="_blank" rel="noreferrer">
                          <img
                            src={urlFotoPortal(token, f.archivo)}
                            alt={f.nota ?? `Foto ${i + 1}`}
                            loading="lazy"
                          />
                        </a>
                        {f.nota && <span>{f.nota}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={estilos.tarjeta} aria-labelledby="t-pagos">
        <h2 id="t-pagos">Pagos de honorarios</h2>
        <dl className={estilos.totales}>
          <div>
            <dt>Honorarios</dt>
            <dd>{totalesTexto(p.totales.honorarios)}</dd>
          </div>
          <div>
            <dt>Pagado</dt>
            <dd>{totalesTexto(p.totales.cobrado)}</dd>
          </div>
          <div>
            <dt>Saldo</dt>
            <dd>{totalesTexto(p.totales.saldo)}</dd>
          </div>
        </dl>
        {p.pagos.length > 0 && (
          <ul className={estilos.lista} aria-label="Pagos registrados">
            {p.pagos.map((c, i) => (
              <li key={i}>
                <span>
                  {fechaCorta(c.fecha)} · {ETIQUETA_ETAPA[c.etapa]}
                </span>
                <span>{textoDinero({ monto: c.monto, moneda: c.moneda })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className={`${estilos.suave} ${estilos.pie}`}>
        Información de solo lectura, actualizada al {fechaCorta(diaDeInstante(p.actualizado_el))}. Ante
        cualquier duda, escribinos.
      </p>
    </>
  );
}
