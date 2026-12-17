import {
  ETIQUETA_ESTADO_CERTIFICADO,
  redondear,
  textoDinero,
  urlArchivoObra,
  type Certificado as CertificadoDto,
  type EstadoCertificado,
  type Moneda,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonEnlace, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import {
  useBorrarCertificado,
  useCambiarEstadoCertificado,
  useCertificado,
  useGuardarCertificado,
  useSubirArchivoObra,
  urlPdfCertificado,
} from "../../datos/obra";
import { numero } from "../formularioPropiedad";
import { fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const formato = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const dinero = (monto: number, moneda: Moneda) => textoDinero({ monto, moneda });
const pct = (n: number) => `${formato.format(n)} %`;
const MAXIMO_FOTOS = 12;

export function Certificado() {
  const id = Number(useParams().id);
  const { data: c, isPending, error } = useCertificado(id);

  if (isPending) return <p role="status">Cargando…</p>;
  if (!c) {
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
          <h1>
            Certificado de avance n.º {c.numero}{" "}
            <span className={propio.chip} data-estado={c.estado}>
              {ETIQUETA_ESTADO_CERTIFICADO[c.estado]}
            </span>
          </h1>
          <p>
            {c.presupuesto.titulo} ·{" "}
            <Link to={`/panel/proyectos/${c.presupuesto.proyecto.id}`} className={estilos.enlace}>
              {c.presupuesto.proyecto.nombre}
            </Link>{" "}
            · versión {c.version_numero} aprobada
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to={`/panel/presupuestos/${c.presupuesto.id}/obra`} variante="secundario">
            Volver a la obra
          </BotonLink>
          <BotonEnlace href={urlPdfCertificado(c.id)} download>
            Descargar PDF
          </BotonEnlace>
        </div>
      </div>

      <EstadoDelCertificado certificado={c} />
      {c.estado === "borrador" ? (
        // `key` con la revisión: después de guardar, el editor arranca de lo guardado.
        <EditorCertificado key={c.revision} certificado={c} />
      ) : (
        <VistaCertificado certificado={c} />
      )}
    </>
  );
}

function Montos({ c }: { c: CertificadoDto }) {
  return (
    <dl className={propio.resumenObra} aria-label="Montos del certificado">
      <div>
        <dt>A cobrar con este certificado</dt>
        <dd>{dinero(c.monto, c.moneda)}</dd>
      </div>
      <div>
        <dt>Certificado hasta este</dt>
        <dd>
          {dinero(c.acumulado, c.moneda)}
          <span>
            {pct(c.total_obra > 0 ? redondear((c.acumulado / c.total_obra) * 100) : 0)} de{" "}
            {dinero(c.total_obra, c.moneda)}
          </span>
        </dd>
      </div>
    </dl>
  );
}

function EstadoDelCertificado({ certificado: c }: { certificado: CertificadoDto }) {
  const cambiar = useCambiarEstadoCertificado(c.presupuesto.id, c.presupuesto.proyecto.id, c.id);
  const borrar = useBorrarCertificado(c.presupuesto.id, c.presupuesto.proyecto.id);
  const navegar = useNavigate();
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [mensaje, setMensaje] = useState("");

  function pasarA(estado: EstadoCertificado) {
    setMensaje("");
    cambiar.mutate(
      { revision: c.revision, estado, fecha },
      { onError: (e) => setMensaje(mensajeDeError(e)) },
    );
  }
  function borrarBorrador() {
    setMensaje("");
    borrar.mutate(c.id, {
      onSuccess: () => void navegar(`/panel/presupuestos/${c.presupuesto.id}/obra`),
      onError: (e) => setMensaje(mensajeDeError(e)),
    });
  }
  const enviar = (e: FormEvent) => e.preventDefault();

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-estado-certificado">
      <h2 id="titulo-estado-certificado">Estado</h2>
      <ul className={propio.listaSimple}>
        <li>Creado por {c.creado_por}.</li>
        {c.emitido_el && <li>Emitido al cliente el {fechaCorta(c.emitido_el)}.</li>}
        {c.cobrado_el && <li>Cobrado el {fechaCorta(c.cobrado_el)}.</li>}
        {c.estado_por && <li>Último cambio de estado: {c.estado_por}.</li>}
      </ul>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Estado del certificado">
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Fecha"
            type="date"
            value={fecha}
            max={hoyEnArgentina()}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>
        <div className={estilos.acciones}>
          {c.estado === "borrador" && (
            <>
              <Boton onClick={() => pasarA("emitido")} disabled={cambiar.isPending}>
                Emitir al cliente
              </Boton>
              <Boton variante="fantasma" onClick={borrarBorrador} disabled={borrar.isPending}>
                Borrar el borrador
              </Boton>
            </>
          )}
          {c.estado === "emitido" && (
            <>
              <Boton onClick={() => pasarA("cobrado")} disabled={cambiar.isPending}>
                Marcar como cobrado
              </Boton>
              <Boton variante="fantasma" onClick={() => pasarA("borrador")} disabled={cambiar.isPending}>
                Volver a borrador
              </Boton>
            </>
          )}
          {c.estado === "cobrado" && (
            <Boton variante="fantasma" onClick={() => pasarA("emitido")} disabled={cambiar.isPending}>
              Deshacer el cobro
            </Boton>
          )}
        </div>
        {c.estado === "borrador" && (
          <p className={estilos.suave}>Una vez emitido, el certificado no se edita más.</p>
        )}
        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
      </form>
    </section>
  );
}

function VistaCertificado({ certificado: c }: { certificado: CertificadoDto }) {
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-avance">
      <h2 id="titulo-avance">Avance por rubro</h2>
      <Montos c={c} />
      <Tabla titulo="Avance por rubro">
        <thead>
          <tr>
            <th>Rubro</th>
            <th className={propio.ocultarAngosto}>Precio del rubro</th>
            <th>Anterior</th>
            <th>Este período</th>
            <th>Acumulado</th>
            <th>A cobrar</th>
          </tr>
        </thead>
        <tbody>
          {c.rubros
            .filter((r) => r.precio > 0)
            .map((r) => (
              <tr key={r.ref}>
                <td>{r.nombre}</td>
                <td className={`${estilos.numero} ${propio.ocultarAngosto}`}>{dinero(r.precio, c.moneda)}</td>
                <td className={estilos.numero}>{pct(r.anterior_pct)}</td>
                <td className={estilos.numero}>
                  {r.avance_pct > 0 ? <strong>{pct(r.avance_pct)}</strong> : "—"}
                </td>
                <td className={estilos.numero}>{pct(r.acumulado_pct)}</td>
                <td className={estilos.numero}>{dinero(r.monto, c.moneda)}</td>
              </tr>
            ))}
        </tbody>
      </Tabla>
      {c.nota && (
        <>
          <h3>Observaciones</h3>
          <p>{c.nota}</p>
        </>
      )}
      <Fotos fotos={c.fotos} />
    </section>
  );
}

function Fotos({ fotos, quitar }: { fotos: string[]; quitar?: (f: string) => void }) {
  if (fotos.length === 0) return quitar ? null : <p className={estilos.suave}>Sin fotos de respaldo.</p>;
  return (
    <ul className={propio.fotos} aria-label="Fotos de respaldo">
      {fotos.map((f, i) => (
        <li key={f}>
          {f.endsWith(".pdf") ? (
            <a href={urlArchivoObra(f)} target="_blank" rel="noreferrer" className={estilos.enlace}>
              PDF {i + 1}
            </a>
          ) : (
            <a href={urlArchivoObra(f)} target="_blank" rel="noreferrer">
              <img src={urlArchivoObra(f)} alt={`Foto de respaldo ${i + 1}`} loading="lazy" />
            </a>
          )}
          {quitar && (
            <Boton variante="fantasma" tamano="chico" onClick={() => quitar(f)}>
              Quitar
            </Boton>
          )}
        </li>
      ))}
    </ul>
  );
}

function EditorCertificado({ certificado: c }: { certificado: CertificadoDto }) {
  const guardar = useGuardarCertificado(c.presupuesto.id, c.presupuesto.proyecto.id, c.id);
  const subir = useSubirArchivoObra();
  const [fecha, setFecha] = useState(c.fecha);
  const [nota, setNota] = useState(c.nota ?? "");
  const [fotos, setFotos] = useState(c.fotos);
  const [avances, setAvances] = useState(
    () => new Map(c.rubros.map((r) => [r.ref, r.acumulado_pct === 0 ? "" : formato.format(r.acumulado_pct)])),
  );
  const [claveArchivo, setClaveArchivo] = useState(0);
  const [mensaje, setMensaje] = useState("");

  const rubros = c.rubros.filter((r) => r.precio > 0);
  // Lo que se cobraría con lo que está escrito (la API lo vuelve a calcular al guardar).
  const leido = (ref: string, anterior: number) => {
    const n = numero(avances.get(ref) ?? "");
    return n === undefined ? anterior : n;
  };
  const errores = rubros.filter((r) => {
    const n = leido(r.ref, r.anterior_pct);
    return Number.isNaN(n) || n < r.anterior_pct || n > 100;
  });
  const monto = redondear(
    rubros.reduce((s, r) => {
      const n = leido(r.ref, r.anterior_pct);
      return Number.isNaN(n) ? s : s + redondear((r.precio * redondear(n - r.anterior_pct)) / 100);
    }, 0),
  );

  function elegirFotos(e: ChangeEvent<HTMLInputElement>) {
    const elegidas = [...(e.target.files ?? [])].slice(0, MAXIMO_FOTOS - fotos.length);
    setMensaje("");
    for (const archivo of elegidas) {
      subir.mutate(archivo, {
        onSuccess: (r) => setFotos((x) => (x.length < MAXIMO_FOTOS ? [...x, r.archivo] : x)),
        onError: (err) => setMensaje(mensajeDeError(err)),
      });
    }
    setClaveArchivo((n) => n + 1);
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (errores.length > 0) {
      return setMensaje(`Revisá el avance de «${errores[0]!.nombre}»: entre el anterior y 100 %.`);
    }
    setMensaje("");
    guardar.mutate(
      {
        revision: c.revision,
        fecha,
        avances: rubros.map((r) => ({ rubro_ref: r.ref, acumulado_pct: leido(r.ref, r.anterior_pct) })),
        fotos,
        nota: nota || null,
      },
      { onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <form onSubmit={enviar} noValidate aria-label="Avance del certificado">
      <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-avance">
        <h2 id="titulo-avance">Avance por rubro</h2>
        <p className={estilos.suave}>
          Escribí el porcentaje acumulado de cada rubro (cuánto lleva hecho en total). Se cobra lo que avanzó
          desde el certificado anterior.
        </p>
        <dl className={propio.resumenObra} aria-label="Montos del certificado">
          <div>
            <dt>A cobrar con este certificado</dt>
            <dd>{dinero(monto, c.moneda)}</dd>
          </div>
          <div>
            <dt>Total de la obra</dt>
            <dd>{dinero(c.total_obra, c.moneda)}</dd>
          </div>
        </dl>
        <Tabla titulo="Avance por rubro">
          <thead>
            <tr>
              <th>Rubro</th>
              <th className={propio.ocultarAngosto}>Precio del rubro</th>
              <th>Anterior</th>
              <th>Acumulado (%)</th>
              <th>A cobrar</th>
            </tr>
          </thead>
          <tbody>
            {rubros.map((r) => {
              const n = leido(r.ref, r.anterior_pct);
              const mal = errores.includes(r);
              return (
                <tr key={r.ref}>
                  <td>{r.nombre}</td>
                  <td className={`${estilos.numero} ${propio.ocultarAngosto}`}>
                    {dinero(r.precio, c.moneda)}
                  </td>
                  <td className={estilos.numero}>{pct(r.anterior_pct)}</td>
                  <td>
                    <input
                      className={`${propio.control} ${propio.inputPct}`}
                      inputMode="decimal"
                      aria-label={`Avance acumulado de ${r.nombre}`}
                      aria-invalid={mal || undefined}
                      placeholder={formato.format(r.anterior_pct)}
                      value={avances.get(r.ref) ?? ""}
                      onChange={(e) => setAvances((m) => new Map(m).set(r.ref, e.target.value))}
                    />
                  </td>
                  <td className={estilos.numero}>
                    {mal
                      ? "—"
                      : dinero(redondear((r.precio * redondear(n - r.anterior_pct)) / 100), c.moneda)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Tabla>
      </section>

      <section
        className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
        aria-labelledby="titulo-respaldo"
      >
        <h2 id="titulo-respaldo">Respaldo</h2>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Fecha del certificado"
            type="date"
            value={fecha}
            max={hoyEnArgentina()}
            onChange={(e) => setFecha(e.target.value)}
          />
          <CampoTexto
            key={claveArchivo}
            etiqueta="Agregar fotos"
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={elegirFotos}
            disabled={fotos.length >= MAXIMO_FOTOS}
            ayuda={
              subir.isPending ? "Subiendo…" : `Hasta ${MAXIMO_FOTOS} archivos. En el PDF van las JPG y PNG.`
            }
          />
        </div>
        <Fotos fotos={fotos} quitar={(f) => setFotos((x) => x.filter((y) => y !== f))} />
        <CampoAreaTexto
          etiqueta="Observaciones (van en el PDF)"
          value={nota}
          maxLength={1000}
          rows={3}
          onChange={(e) => setNota(e.target.value)}
        />
        <div className={estilos.acciones}>
          <Boton type="submit" disabled={guardar.isPending || subir.isPending}>
            Guardar el borrador
          </Boton>
        </div>
        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
      </section>
    </form>
  );
}
