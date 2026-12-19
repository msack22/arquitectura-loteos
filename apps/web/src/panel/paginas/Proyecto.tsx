import {
  ESTADOS_ETAPA,
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ETAPA,
  ETIQUETA_MEDIO_COBRO,
  ETIQUETA_TIPO_OBRA,
  MEDIOS_COBRO,
  MONEDAS,
  textoDinero,
  type CambioEtapa,
  type EstadoEtapa,
  type EtapaClave,
  type EtapaDetalle,
  type HonorarioEtapa,
  type MedioCobro,
  type Moneda,
  type ProyectoDetalle,
} from "@asociados/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import { usePropiedades } from "../../datos/propiedades";
import {
  useAgregarHito,
  useAnularCobro,
  useBorrarHito,
  useCambiarEtapa,
  useLineaDeTiempo,
  useProyecto,
  useRegistrarCobro,
} from "../../datos/proyectos";
import { useSesion } from "../../datos/sesion";
import { numero } from "../formularioPropiedad";
import { PortalDelProyecto } from "../portal/PortalDelProyecto";
import { PlanosDelProyecto } from "../planos/PlanosDelProyecto";
import { PresupuestosDelProyecto } from "../presupuestos/PresupuestosDelProyecto";
import {
  LibroDeObra,
  PendientesDelProyecto,
  VisitasDelProyecto,
} from "../seguimiento/SeguimientoDelProyecto";
import { TramitesDelProyecto } from "../tramites/TramitesDelProyecto";
import { fechaCorta, hoyEnArgentina, totalesTexto, ubicacionTexto } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

export function Proyecto() {
  const id = Number(useParams().id);
  const { data: p, isPending, error } = useProyecto(id);
  const propiedades = usePropiedades().data ?? [];

  if (isPending) return <p role="status">Cargando…</p>;
  if (!p) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver al listado</Link>
      </p>
    );
  }
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{p.nombre}</h1>
          <p>
            {p.cliente.nombre} ·{" "}
            <span className={propio.chip} data-estado={p.estado}>
              {ETIQUETA_ESTADO_PROYECTO[p.estado]}
            </span>
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to="/panel/proyectos" variante="secundario">
            Volver
          </BotonLink>
          <BotonLink to={`/panel/proyectos/${p.id}/visitas/nueva`}>Cargar visita</BotonLink>
          <BotonLink to={`/panel/proyectos/${p.id}/editar`} variante="secundario">
            Editar datos
          </BotonLink>
        </div>
      </div>

      <dl className={propio.datos}>
        <div>
          <dt>Ubicación</dt>
          <dd>{ubicacionTexto(p.ubicacion, propiedades)}</dd>
        </div>
        <div>
          <dt>Obra</dt>
          <dd>{ETIQUETA_TIPO_OBRA[p.tipo_obra]}</dd>
        </div>
        <div>
          <dt>Superficie</dt>
          <dd>{p.superficie_m2 ? `${p.superficie_m2.toLocaleString("es-AR")} m²` : "—"}</dd>
        </div>
        <div>
          <dt>Honorario total</dt>
          <dd>{p.honorario_total ? textoDinero(p.honorario_total) : "Sin definir"}</dd>
        </div>
        <div>
          <dt>Etapa actual</dt>
          <dd>{p.etapa_actual ? ETIQUETA_ETAPA[p.etapa_actual] : "Todas terminadas"}</dd>
        </div>
      </dl>
      {p.notas && <p className={estilos.suave}>{p.notas}</p>}

      <ul className={propio.totales} aria-label="Honorarios">
        <li className={estilos.tarjeta}>
          <span className={estilos.suave}>Honorarios</span>
          <strong>{totalesTexto(p.totales.honorarios)}</strong>
        </li>
        <li className={estilos.tarjeta}>
          <span className={estilos.suave}>Cobrado</span>
          <strong>{totalesTexto(p.totales.cobrado)}</strong>
        </li>
        <li className={estilos.tarjeta}>
          <span className={estilos.suave}>Saldo a cobrar</span>
          <strong>{totalesTexto(p.totales.saldo)}</strong>
        </li>
      </ul>

      <div className={propio.grilla}>
        <div className={propio.columna}>
          <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-etapas">
            <h2 id="titulo-etapas">Etapas y honorarios</h2>
            {p.etapas.map((e) => (
              // `key` con la versión: después de guardar, cada fila arranca de los datos nuevos.
              <EditorEtapa key={`${e.clave}-${p.version}`} proyecto={p} etapa={e} />
            ))}
          </section>
          <VisitasDelProyecto proyectoId={p.id} />
          <PendientesDelProyecto proyectoId={p.id} />
          <Cobros proyecto={p} />
          <PresupuestosDelProyecto proyectoId={p.id} />
          <TramitesDelProyecto proyectoId={p.id} />
          <PlanosDelProyecto proyectoId={p.id} />
          <LibroDeObra proyectoId={p.id} />
          <PortalDelProyecto proyectoId={p.id} />
        </div>
        <LineaDeTiempo proyecto={p} />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Etapas

const textoNumero = (n: number) => String(n).replace(".", ",");

function EditorEtapa({ proyecto, etapa }: { proyecto: ProyectoDetalle; etapa: EtapaDetalle }) {
  const h = etapa.honorario;
  const [estado, setEstado] = useState<EstadoEtapa>(etapa.estado);
  const [inicio, setInicio] = useState(etapa.inicio_el ?? "");
  const [previsto, setPrevisto] = useState(etapa.fin_previsto_el ?? "");
  const [fin, setFin] = useState(etapa.fin_el ?? "");
  const [tipo, setTipo] = useState<"" | HonorarioEtapa["tipo"]>(h?.tipo ?? "");
  const [valor, setValor] = useState(
    h?.tipo === "monto" ? textoNumero(h.monto) : h?.tipo === "porcentaje" ? textoNumero(h.porcentaje) : "",
  );
  const [moneda, setMoneda] = useState<Moneda>(
    h?.tipo === "monto" ? h.moneda : (proyecto.honorario_total?.moneda ?? "USD"),
  );
  const [mensaje, setMensaje] = useState("");
  const cambiar = useCambiarEtapa(proyecto.id);
  const hoy = hoyEnArgentina();
  const nombre = ETIQUETA_ETAPA[etapa.clave];

  const valorNumero = numero(valor);
  const honorario: HonorarioEtapa | null | undefined =
    tipo === ""
      ? null
      : valorNumero === undefined
        ? undefined // incompleto
        : tipo === "monto"
          ? { tipo, monto: valorNumero, moneda }
          : { tipo, porcentaje: valorNumero };

  const cambio: CambioEtapa = { version: proyecto.version };
  if (estado !== etapa.estado) cambio.estado = estado;
  if (estado !== "pendiente" && inicio && inicio !== etapa.inicio_el) cambio.inicio_el = inicio;
  if ((previsto || null) !== etapa.fin_previsto_el) cambio.fin_previsto_el = previsto || null;
  if (estado === "terminada" && fin && fin !== etapa.fin_el) cambio.fin_el = fin;
  if (honorario !== undefined && JSON.stringify(honorario) !== JSON.stringify(etapa.honorario)) {
    cambio.honorario = honorario;
  }
  const hayCambios = Object.keys(cambio).length > 1;

  function alCambiarEstado(nuevo: EstadoEtapa) {
    setEstado(nuevo);
    setMensaje("");
    if (nuevo !== "pendiente" && !inicio) setInicio(hoy);
    if (nuevo === "terminada" && !fin) setFin(hoy);
  }

  function guardar() {
    setMensaje("");
    cambiar.mutate({ clave: etapa.clave, cambio }, { onError: (err) => setMensaje(mensajeDeError(err)) });
  }

  return (
    <div className={propio.etapa} role="group" aria-label={nombre}>
      <h3>
        {nombre}
        <span className={propio.chip} data-estado={etapa.atrasada ? "atrasada" : etapa.estado}>
          {etapa.atrasada ? "Atrasada" : ETIQUETA_ESTADO_ETAPA[etapa.estado]}
        </span>
      </h3>
      <label>
        Estado
        <select
          className={propio.control}
          value={estado}
          onChange={(e) => alCambiarEstado(e.target.value as EstadoEtapa)}
        >
          {ESTADOS_ETAPA.map((e) => (
            <option key={e} value={e}>
              {ETIQUETA_ESTADO_ETAPA[e]}
            </option>
          ))}
        </select>
      </label>
      {estado !== "pendiente" && (
        <label>
          Inicio
          <input
            type="date"
            className={propio.control}
            value={inicio}
            max={hoy}
            onChange={(e) => setInicio(e.target.value)}
          />
        </label>
      )}
      {estado === "terminada" ? (
        <label>
          Fin
          <input
            type="date"
            className={propio.control}
            value={fin}
            min={inicio || undefined}
            max={hoy}
            onChange={(e) => setFin(e.target.value)}
          />
        </label>
      ) : (
        <label>
          Fin previsto
          <input
            type="date"
            className={propio.control}
            value={previsto}
            min={inicio || undefined}
            onChange={(e) => setPrevisto(e.target.value)}
          />
        </label>
      )}
      <label className={propio.campoHonorario}>
        Honorario
        <span className={propio.honorario}>
          <select
            className={propio.control}
            value={tipo}
            onChange={(e) => setTipo(e.target.value as typeof tipo)}
            aria-label={`Forma del honorario de ${nombre}`}
          >
            <option value="">Sin definir</option>
            <option value="porcentaje">% del total</option>
            <option value="monto">Monto fijo</option>
          </select>
          {tipo === "monto" && (
            <select
              className={propio.control}
              value={moneda}
              onChange={(e) => setMoneda(e.target.value as Moneda)}
              aria-label={`Moneda del honorario de ${nombre}`}
            >
              {MONEDAS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
        </span>
      </label>
      {tipo && (
        <label>
          {tipo === "porcentaje" ? "Porcentaje" : "Monto"}
          <input
            className={propio.control}
            inputMode="decimal"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            aria-invalid={valorNumero === undefined || undefined}
          />
        </label>
      )}
      <div className={propio.cuenta}>
        <span className={estilos.suave}>
          {etapa.honorario_calculado
            ? `${textoDinero(etapa.honorario_calculado)} · cobrado ${textoDinero({ monto: etapa.cobrado, moneda: etapa.honorario_calculado.moneda })} · saldo ${textoDinero({ monto: etapa.saldo ?? 0, moneda: etapa.honorario_calculado.moneda })}`
            : h?.tipo === "porcentaje"
              ? "Falta el honorario total del proyecto para calcularlo."
              : "Sin honorario."}
        </span>
        <Boton
          tamano="chico"
          onClick={guardar}
          disabled={!hayCambios || honorario === undefined || cambiar.isPending}
        >
          {cambiar.isPending ? "Guardando…" : "Guardar"}
        </Boton>
      </div>
      {mensaje && (
        <p className={`${estilos.error} ${propio.cuenta}`} role="alert">
          {mensaje}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cobros

function Cobros({ proyecto }: { proyecto: ProyectoDetalle }) {
  const conHonorario = proyecto.etapas.filter((e) => e.honorario_calculado);
  const [etapa, setEtapa] = useState<EtapaClave | "">(
    // Propone la primera etapa con algo por cobrar.
    (conHonorario.find((e) => (e.saldo ?? 0) > 0) ?? conHonorario[0])?.clave ?? "",
  );
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState<MedioCobro>("transferencia");
  const [nota, setNota] = useState("");
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const registrar = useRegistrarCobro(proyecto.id);
  const anular = useAnularCobro(proyecto.id);
  const [aAnular, setAAnular] = useState<number | null>(null);
  const esAdmin = useSesion().data?.usuario.rol === "admin";
  const elegida = conHonorario.find((e) => e.clave === etapa);

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = numero(monto);
    if (!elegida || !n || n <= 0) {
      setMensaje({ ok: false, texto: "Elegí la etapa y escribí el monto." });
      return;
    }
    setMensaje(null);
    registrar.mutate(
      {
        version: proyecto.version,
        etapa: elegida.clave,
        fecha,
        monto: n,
        moneda: elegida.honorario_calculado!.moneda,
        medio,
        nota: nota || null,
      },
      {
        onSuccess: () => {
          setMonto("");
          setNota("");
          setMensaje({ ok: true, texto: "Cobro registrado." });
        },
        onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }),
      },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-cobros">
      <h2 id="titulo-cobros">Cobros de honorarios</h2>
      {conHonorario.length === 0 ? (
        <p className={estilos.suave}>Definí el honorario de alguna etapa para registrar cobros.</p>
      ) : (
        <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Registrar cobro">
          <div className={propio.fila}>
            <CampoSelect
              etiqueta="Etapa"
              value={etapa}
              onChange={(e) => setEtapa(e.target.value as EtapaClave)}
            >
              {conHonorario.map((e) => (
                <option key={e.clave} value={e.clave}>
                  {ETIQUETA_ETAPA[e.clave]} (saldo{" "}
                  {textoDinero({ monto: e.saldo ?? 0, moneda: e.honorario_calculado!.moneda })})
                </option>
              ))}
            </CampoSelect>
            <CampoTexto
              etiqueta={`Monto (${elegida?.honorario_calculado?.moneda ?? ""})`}
              inputMode="decimal"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
            />
            <CampoTexto
              etiqueta="Fecha"
              type="date"
              value={fecha}
              max={hoyEnArgentina()}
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
          </div>
          <div className={propio.fila}>
            <CampoTexto
              etiqueta="Nota"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              maxLength={300}
            />
          </div>
          <div className={estilos.acciones}>
            <Boton type="submit" disabled={registrar.isPending}>
              {registrar.isPending ? "Registrando…" : "Registrar cobro"}
            </Boton>
          </div>
          {mensaje && (
            <p className={mensaje.ok ? estilos.exito : estilos.error} role="status">
              {mensaje.texto}
            </p>
          )}
        </form>
      )}
      {proyecto.cobros.length > 0 && (
        <Tabla titulo="Cobros registrados">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Etapa</th>
              <th className={estilos.numero}>Monto</th>
              <th>Medio</th>
              {esAdmin && <th>Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {proyecto.cobros.map((c) => (
              <tr key={c.id}>
                <td>{fechaCorta(c.fecha)}</td>
                <td>
                  {ETIQUETA_ETAPA[c.etapa]}
                  <div className={estilos.suave}>
                    {[c.nota, `cargó ${c.registrado_por}`].filter(Boolean).join(" · ")}
                  </div>
                </td>
                <td className={estilos.numero}>{textoDinero(c)}</td>
                <td>{ETIQUETA_MEDIO_COBRO[c.medio]}</td>
                {esAdmin && (
                  <td>
                    {aAnular === c.id ? (
                      <div className={estilos.acciones}>
                        <Boton
                          tamano="chico"
                          onClick={() =>
                            anular.mutate(c.id, {
                              onSettled: () => setAAnular(null),
                              onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }),
                            })
                          }
                          disabled={anular.isPending}
                        >
                          Confirmar
                        </Boton>
                        <Boton variante="fantasma" tamano="chico" onClick={() => setAAnular(null)}>
                          No
                        </Boton>
                      </div>
                    ) : (
                      <Boton variante="secundario" tamano="chico" onClick={() => setAAnular(c.id)}>
                        Anular
                      </Boton>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Línea de tiempo

function LineaDeTiempo({ proyecto }: { proyecto: ProyectoDetalle }) {
  const { data, isPending, error } = useLineaDeTiempo(proyecto.id);
  const borrar = useBorrarHito(proyecto.id);
  // Lo más nuevo arriba; lo que todavía no pasó, por encima de la marca de hoy.
  const eventos = [...(data ?? [])].reverse();
  const primeraPasada = eventos.findIndex((e) => !e.futuro);

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-linea">
      <h2 id="titulo-linea">Línea de tiempo</h2>
      <NuevoHito proyectoId={proyecto.id} />
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : (
        <ol className={propio.linea} aria-label="Eventos del proyecto">
          {eventos.map((e, i) => (
            <FragmentoEvento key={`${e.fecha}-${e.tipo}-${e.titulo}-${i}`} hoy={i === primeraPasada}>
              <li data-tipo={e.tipo} data-futuro={e.futuro} data-atrasado={e.atrasado}>
                <span className={estilos.suave}>{fechaCorta(e.fecha)}</span>
                <strong>{e.titulo}</strong>
                {e.detalle && <p>{e.detalle}</p>}
                {e.hito_id !== null && (
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    onClick={() => borrar.mutate(e.hito_id!)}
                    disabled={borrar.isPending}
                    aria-label={`Borrar el hito ${e.titulo}`}
                  >
                    Borrar
                  </Boton>
                )}
              </li>
            </FragmentoEvento>
          ))}
        </ol>
      )}
    </section>
  );
}

function FragmentoEvento({ hoy, children }: { hoy: boolean; children: ReactNode }) {
  return (
    <>
      {hoy && (
        <li className={propio.hoy} aria-label="Hoy">
          Hoy
        </li>
      )}
      {children}
    </>
  );
}

function NuevoHito({ proyectoId }: { proyectoId: number }) {
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [titulo, setTitulo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [mensaje, setMensaje] = useState("");
  const agregar = useAgregarHito(proyectoId);

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setMensaje("Escribí qué pasó (o qué va a pasar).");
      return;
    }
    setMensaje("");
    agregar.mutate(
      { fecha, titulo, detalle: detalle || null },
      {
        onSuccess: () => {
          setTitulo("");
          setDetalle("");
        },
        onError: (err) => setMensaje(mensajeDeError(err)),
      },
    );
  }

  return (
    <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Agregar hito">
      <div className={propio.fila}>
        <CampoTexto
          etiqueta="Hito"
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Reunión, entrega, decisión del cliente…"
          maxLength={120}
          error={mensaje || undefined}
        />
        <CampoTexto etiqueta="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <CampoTexto
        etiqueta="Detalle (opcional)"
        value={detalle}
        onChange={(e) => setDetalle(e.target.value)}
        maxLength={1000}
      />
      <div className={estilos.acciones}>
        <Boton type="submit" variante="secundario" disabled={agregar.isPending}>
          {agregar.isPending ? "Agregando…" : "Agregar hito"}
        </Boton>
      </div>
    </form>
  );
}
