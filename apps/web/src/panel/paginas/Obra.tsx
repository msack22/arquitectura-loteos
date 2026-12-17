import {
  ETIQUETA_ESTADO_CERTIFICADO,
  MONEDAS,
  textoDinero,
  urlArchivoObra,
  type Gasto,
  type Moneda,
  type TableroObra,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import {
  useAnularGasto,
  useCrearCertificado,
  useRegistrarGasto,
  useSubirArchivoObra,
  useTableroObra,
} from "../../datos/obra";
import { useContactos } from "../../datos/proyectos";
import { numero } from "../formularioPropiedad";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const formato = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const dinero = (monto: number, moneda: Moneda) => textoDinero({ monto, moneda });
const pct = (n: number | null) => (n === null ? "—" : `${formato.format(n)} %`);
const signo = (n: number) => (n > 0 ? "sube" : n < 0 ? "baja" : undefined);
/** Ancho de una barra: entre 0 y 100 %. */
const ancho = (n: number | null) => `${Math.min(100, Math.max(0, n ?? 0))}%`;

/** Gastos, certificados y presupuestado contra real de un presupuesto (contra su versión aprobada). */
export function Obra() {
  const id = Number(useParams().id);
  const { data: t, isPending, error } = useTableroObra(id);

  if (isPending) return <p role="status">Cargando…</p>;
  if (!t) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver a proyectos</Link>
      </p>
    );
  }
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Obra: {t.presupuesto.titulo}</h1>
          <p>
            Gastos y certificados de{" "}
            <Link to={`/panel/proyectos/${t.presupuesto.proyecto.id}`} className={estilos.enlace}>
              {t.presupuesto.proyecto.nombre}
            </Link>
            {t.version && <> · se miden contra la versión {t.version.numero} aprobada del presupuesto</>}
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to={`/panel/presupuestos/${t.presupuesto.id}`} variante="secundario">
            Ver el presupuesto
          </BotonLink>
        </div>
      </div>

      {!t.version ? (
        <section className={`${estilos.tarjeta} ${propio.seccion}`}>
          <h2>Falta la aprobación del cliente</h2>
          <p>
            Los gastos y los certificados se miden contra la versión del presupuesto que aprobó el cliente.
            Marcala como aprobada en{" "}
            <Link to={`/panel/presupuestos/${t.presupuesto.id}`}>el presupuesto</Link> y volvé.
          </p>
        </section>
      ) : (
        <>
          <Resumen tablero={t} moneda={t.version.moneda} />
          <Rubros tablero={t} moneda={t.version.moneda} />
          <Certificados tablero={t} />
          <Gastos tablero={t} moneda={t.version.moneda} />
        </>
      )}
    </>
  );
}

function Resumen({ tablero: t, moneda }: { tablero: TableroObra; moneda: Moneda }) {
  const x = t.totales;
  const avance = x.total_obra > 0 ? (x.certificado / x.total_obra) * 100 : 0;
  return (
    <dl className={propio.resumenObra} aria-label="Resumen de la obra">
      <div>
        <dt>Total de la obra</dt>
        <dd>{dinero(x.total_obra, moneda)}</dd>
      </div>
      <div>
        <dt>Certificado</dt>
        <dd>
          {dinero(x.certificado, moneda)}
          <span>{pct(Math.round(avance * 100) / 100)} de la obra</span>
        </dd>
      </div>
      <div>
        <dt>Cobrado</dt>
        <dd>{dinero(x.cobrado, moneda)}</dd>
      </div>
      <div>
        <dt>Saldo a cobrar</dt>
        <dd>
          {dinero(x.a_cobrar, moneda)}
          <span>certificados emitidos sin cobrar</span>
        </dd>
      </div>
      <div>
        <dt>Falta certificar</dt>
        <dd>{dinero(x.falta_certificar, moneda)}</dd>
      </div>
      <div>
        <dt>Gastado</dt>
        <dd>
          {dinero(x.gastado, moneda)}
          <span>
            {pct(x.consumido_pct)} de {dinero(x.presupuestado, moneda)}
          </span>
        </dd>
      </div>
    </dl>
  );
}

function Rubros({ tablero: t, moneda }: { tablero: TableroObra; moneda: Moneda }) {
  const x = t.totales;
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-rubros">
      <h2 id="titulo-rubros">Presupuestado contra real</h2>
      <p className={estilos.suave}>
        Presupuestado: costo directo del rubro más IVA, para compararlo con comprobantes que ya traen IVA.
        Desvío positivo: se gastó de más.
      </p>
      {t.sin_convertir > 0 && (
        <p className={estilos.error} role="alert">
          {t.sin_convertir === 1
            ? "Un gasto en otra moneda no suma"
            : `${t.sin_convertir} gastos en otra moneda no suman`}{" "}
          porque falta el tipo de cambio de su fecha. Cargalo en <Link to="/panel/indices">Índices</Link>.
        </p>
      )}
      <Tabla titulo="Presupuestado contra real por rubro">
        <thead>
          <tr>
            <th>Rubro</th>
            <th>Presupuestado</th>
            <th>Gastado</th>
            <th>Desvío</th>
            <th>Gastado / avance</th>
          </tr>
        </thead>
        <tbody>
          {t.rubros.map((r) => (
            <tr key={r.ref}>
              <td>{r.nombre}</td>
              <td className={estilos.numero}>{dinero(r.presupuestado, moneda)}</td>
              <td className={estilos.numero}>{dinero(r.gastado, moneda)}</td>
              <td className={estilos.numero} data-signo={signo(r.desvio)}>
                {r.desvio > 0 ? "+" : ""}
                {dinero(r.desvio, moneda)}
              </td>
              <td>
                <div
                  className={propio.barras}
                  role="img"
                  aria-label={`Gastado ${pct(r.consumido_pct)} de lo presupuestado; certificado ${pct(r.avance_pct)}`}
                >
                  <div
                    className={propio.barra}
                    data-tipo="gasto"
                    data-excede={r.consumido_pct !== null && r.consumido_pct > Math.max(r.avance_pct, 0) + 10}
                  >
                    <span style={{ width: ancho(r.consumido_pct ?? (r.gastado > 0 ? 100 : 0)) }} />
                  </div>
                  <div className={propio.barra} data-tipo="avance">
                    <span style={{ width: ancho(r.avance_pct) }} />
                  </div>
                </div>
              </td>
            </tr>
          ))}
          {t.sin_rubro > 0 && (
            <tr>
              <td>Sin rubro</td>
              <td className={estilos.numero}>—</td>
              <td className={estilos.numero}>{dinero(t.sin_rubro, moneda)}</td>
              <td />
              <td />
            </tr>
          )}
          <tr className={propio.filaTotal}>
            <td>Total</td>
            <td className={estilos.numero}>{dinero(x.presupuestado, moneda)}</td>
            <td className={estilos.numero}>{dinero(x.gastado, moneda)}</td>
            <td className={estilos.numero} data-signo={signo(x.desvio)}>
              {x.desvio > 0 ? "+" : ""}
              {dinero(x.desvio, moneda)}
            </td>
            <td />
          </tr>
        </tbody>
      </Tabla>
      <p className={propio.referencias} aria-hidden="true">
        <span>Gastado de lo presupuestado (rojo si va más de 10 puntos por delante del avance)</span>
        <span data-tipo="avance">Avance certificado</span>
      </p>
    </section>
  );
}

function Certificados({ tablero: t }: { tablero: TableroObra }) {
  const crear = useCrearCertificado(t.presupuesto.id, t.presupuesto.proyecto.id);
  const navegar = useNavigate();
  const [mensaje, setMensaje] = useState("");
  const borrador = t.certificados.find((c) => c.estado === "borrador");

  function nuevo() {
    setMensaje("");
    crear.mutate(undefined, {
      onSuccess: (c) => void navegar(`/panel/certificados/${c.id}`),
      onError: (e) => setMensaje(mensajeDeError(e)),
    });
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-certificados">
      <h2 id="titulo-certificados">Certificados de avance</h2>
      {t.certificados.length === 0 ? (
        <p className={estilos.suave}>
          Todavía no hay certificados. Cada uno indica cuánto avanzó cada rubro, y se cobra lo que avanzó
          desde el anterior.
        </p>
      ) : (
        <ul className={propio.listaSimple}>
          {t.certificados.map((c) => (
            <li key={c.id}>
              <Link to={`/panel/certificados/${c.id}`} className={estilos.enlace}>
                Certificado n.º {c.numero}
              </Link>{" "}
              <span className={propio.chip} data-estado={c.estado}>
                {ETIQUETA_ESTADO_CERTIFICADO[c.estado]}
              </span>{" "}
              {dinero(c.monto, c.moneda)} ·{" "}
              <span className={estilos.suave}>
                {c.cobrado_el
                  ? `cobrado el ${fechaCorta(c.cobrado_el)}`
                  : c.emitido_el
                    ? `emitido el ${fechaCorta(c.emitido_el)}`
                    : `fecha ${fechaCorta(c.fecha)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className={estilos.acciones}>
        {borrador ? (
          <BotonLink to={`/panel/certificados/${borrador.id}`}>Seguir con el borrador</BotonLink>
        ) : (
          <Boton onClick={nuevo} disabled={crear.isPending}>
            Nuevo certificado
          </Boton>
        )}
      </div>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </section>
  );
}

function Gastos({ tablero: t, moneda }: { tablero: TableroObra; moneda: Moneda }) {
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-gastos">
      <h2 id="titulo-gastos">Gastos</h2>
      <NuevoGasto tablero={t} moneda={moneda} />
      {t.gastos.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay gastos cargados.</p>
      ) : (
        <ListaGastos tablero={t} />
      )}
    </section>
  );
}

function NuevoGasto({ tablero: t, moneda }: { tablero: TableroObra; moneda: Moneda }) {
  const registrar = useRegistrarGasto(t.presupuesto.id, t.presupuesto.proyecto.id);
  const subir = useSubirArchivoObra();
  const proveedores = (useContactos().data ?? []).filter((c) => c.tipo !== "cliente");
  // Cambiar la clave vacía el campo de archivo después de cargar el gasto.
  const [claveArchivo, setClaveArchivo] = useState(0);
  const vacio = { fecha: hoyEnArgentina(), rubro: "", proveedor: "", descripcion: "", moneda, monto: "" };
  const [f, setF] = useState(vacio);
  const [comprobante, setComprobante] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [exito, setExito] = useState("");
  const cambiar = (campo: keyof typeof vacio) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [campo]: e.target.value }));

  function elegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const elegido = e.target.files?.[0];
    if (!elegido) return;
    setMensaje("");
    subir.mutate(elegido, {
      onSuccess: (r) => setComprobante(r.archivo),
      onError: (err) => {
        setMensaje(mensajeDeError(err));
        setComprobante(null);
        setClaveArchivo((n) => n + 1);
      },
    });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    setExito("");
    const monto = numero(f.monto);
    if (!f.descripcion.trim()) return setMensaje("Escribí qué se compró o qué se pagó.");
    if (monto === undefined || Number.isNaN(monto) || monto <= 0) return setMensaje("Escribí el monto.");
    setMensaje("");
    registrar.mutate(
      {
        fecha: f.fecha,
        rubro_ref: f.rubro || null,
        proveedor_id: f.proveedor ? Number(f.proveedor) : null,
        descripcion: f.descripcion,
        moneda: f.moneda,
        monto,
        comprobante,
      },
      {
        onSuccess: (g) => {
          setF({ ...vacio, fecha: f.fecha, rubro: f.rubro, moneda: f.moneda });
          setComprobante(null);
          setClaveArchivo((n) => n + 1);
          setExito(`Gasto cargado: ${g.descripcion}.`);
        },
        onError: (err) => setMensaje(mensajeDeError(err)),
      },
    );
  }

  return (
    <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Nuevo gasto">
      <div className={propio.fila}>
        <CampoTexto
          etiqueta="Fecha"
          type="date"
          value={f.fecha}
          max={hoyEnArgentina()}
          onChange={cambiar("fecha")}
        />
        <CampoSelect etiqueta="Rubro" value={f.rubro} onChange={cambiar("rubro")}>
          <option value="">Sin rubro</option>
          {t.rubros
            .filter((r) => r.presupuestado > 0 || r.gastado > 0)
            .map((r) => (
              <option key={r.ref} value={r.ref}>
                {r.nombre}
              </option>
            ))}
        </CampoSelect>
        <CampoSelect etiqueta="Proveedor (opcional)" value={f.proveedor} onChange={cambiar("proveedor")}>
          <option value="">—</option>
          {proveedores.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </CampoSelect>
      </div>
      <div className={propio.fila}>
        <CampoTexto
          etiqueta="Descripción"
          placeholder="Ladrillos, flete, jornales…"
          value={f.descripcion}
          maxLength={200}
          onChange={cambiar("descripcion")}
        />
        <CampoSelect etiqueta="Moneda" value={f.moneda} onChange={cambiar("moneda")}>
          {MONEDAS.map((m) => (
            <option key={m} value={m}>
              {m === "ARS" ? "Pesos" : "Dólares"}
            </option>
          ))}
        </CampoSelect>
        <CampoTexto
          etiqueta="Monto con IVA"
          inputMode="decimal"
          value={f.monto}
          onChange={cambiar("monto")}
          ayuda={f.moneda !== moneda ? "Se convierte con el tipo de cambio de su fecha." : undefined}
        />
        <CampoTexto
          key={claveArchivo}
          etiqueta="Comprobante (opcional)"
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          onChange={elegirArchivo}
          ayuda={
            subir.isPending ? "Subiendo…" : comprobante ? "Comprobante listo." : "Foto o PDF, hasta 10 MB."
          }
        />
      </div>
      <div className={estilos.acciones}>
        <Boton type="submit" disabled={registrar.isPending || subir.isPending}>
          Cargar gasto
        </Boton>
      </div>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
      {exito && (
        <p className={estilos.exito} role="status">
          {exito}
        </p>
      )}
    </form>
  );
}

function ListaGastos({ tablero: t }: { tablero: TableroObra }) {
  const anular = useAnularGasto(t.presupuesto.id, t.presupuesto.proyecto.id);
  const [aAnular, setAAnular] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [mensaje, setMensaje] = useState("");

  function confirmar(g: Gasto) {
    if (!motivo.trim()) return setMensaje("Escribí por qué se anula: queda registrado.");
    setMensaje("");
    anular.mutate(
      { id: g.id, motivo },
      {
        onSuccess: () => {
          setAAnular(null);
          setMotivo("");
        },
        onError: (e) => setMensaje(mensajeDeError(e)),
      },
    );
  }

  return (
    <>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
      <Tabla titulo="Gastos cargados">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Descripción</th>
            <th>Rubro</th>
            <th>Proveedor</th>
            <th>Monto</th>
            <th>Comprobante</th>
            <th>
              <span className="solo-lectores">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {t.gastos.map((g) => (
            <tr key={g.id} className={g.anulado ? propio.anulado : undefined}>
              <td>{fechaCorta(g.fecha)}</td>
              <td>{g.descripcion}</td>
              <td>{g.rubro ?? "Sin rubro"}</td>
              <td>{g.proveedor?.nombre ?? "—"}</td>
              <td className={estilos.numero}>
                {dinero(g.monto, g.moneda)}
                {g.tipo_cambio && g.monto_presupuesto !== null && t.version && (
                  <span className={estilos.suave}> ({dinero(g.monto_presupuesto, t.version.moneda)})</span>
                )}
              </td>
              <td>
                {g.comprobante ? (
                  <a
                    href={urlArchivoObra(g.comprobante)}
                    target="_blank"
                    rel="noreferrer"
                    className={estilos.enlace}
                  >
                    Ver
                  </a>
                ) : (
                  "—"
                )}
              </td>
              <td>
                {g.anulado ? (
                  <span>
                    Anulado por {g.anulado.por}: {g.anulado.motivo}
                  </span>
                ) : aAnular === g.id ? (
                  <div className={propio.fila}>
                    <CampoTexto
                      etiqueta="Motivo"
                      value={motivo}
                      maxLength={300}
                      onChange={(e) => setMotivo(e.target.value)}
                    />
                    <Boton tamano="chico" onClick={() => confirmar(g)} disabled={anular.isPending}>
                      Anular
                    </Boton>
                    <Boton variante="fantasma" tamano="chico" onClick={() => setAAnular(null)}>
                      Cancelar
                    </Boton>
                  </div>
                ) : (
                  <Boton
                    variante="secundario"
                    tamano="chico"
                    onClick={() => {
                      setAAnular(g.id);
                      setMotivo("");
                    }}
                  >
                    Anular
                  </Boton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    </>
  );
}
