import {
  calcularPresupuesto,
  ETIQUETA_ESTADO_VERSION,
  ETIQUETA_SERIE,
  ETIQUETA_UNIDAD,
  MONEDAS,
  SERIES_INDICE,
  textoDinero,
  textoImporte,
  UNIDADES,
  type Actualizacion,
  type ContenidoVersion,
  type EstadoVersion,
  type Moneda,
  type OrigenVersion,
  type Presupuesto as PresupuestoDto,
  type RubroCalculado,
  type SerieIndice,
  type TotalesVersion,
  type Unidad,
  type VersionDetalle,
} from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Boton, BotonEnlace, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import {
  useCambiarEstadoVersion,
  useComparacion,
  useCrearVersion,
  useGuardarVersion,
  useIndices,
  usePresupuesto,
  urlPdf,
  useVersion,
} from "../../datos/presupuestos";
import { numero } from "../formularioPropiedad";
import { diaDeInstante, fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const formato = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const formatoFactor = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });

/** AAAA-MM del mes anterior al de una fecha AAAA-MM-DD. */
function mesAnterior(fecha: string) {
  const [a, m] = fecha.split("-").map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
const dinero = (monto: number, moneda: Moneda) => textoDinero({ monto, moneda });
const textoNumero = (n: number) => (n === 0 ? "" : String(n).replace(".", ","));
const porcentaje = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : ""}${formato.format(n)} %`);

export function Presupuesto() {
  const id = Number(useParams().id);
  const [busqueda, setBusqueda] = useSearchParams();
  const { data: p, isPending, error } = usePresupuesto(id);
  const pedida = Number(busqueda.get("v"));
  const numeroVersion = p
    ? p.versiones.some((v) => v.numero === pedida)
      ? pedida
      : p.versiones[0]!.numero
    : null;
  const version = useVersion(id, numeroVersion);
  const elegir = (n: number) => setBusqueda({ v: String(n) });

  if (isPending) return <p role="status">Cargando…</p>;
  if (!p) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver a proyectos</Link>
      </p>
    );
  }
  const v = version.data;
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{p.titulo}</h1>
          <p>
            Presupuesto de{" "}
            <Link to={`/panel/proyectos/${p.proyecto.id}`} className={estilos.enlace}>
              {p.proyecto.nombre}
            </Link>
          </p>
        </div>
        <div className={estilos.acciones}>
          <BotonLink to={`/panel/proyectos/${p.proyecto.id}`} variante="secundario">
            Volver al proyecto
          </BotonLink>
          {p.versiones.some((x) => x.estado === "aprobado") && (
            <BotonLink to={`/panel/presupuestos/${p.id}/obra`} variante="secundario">
              Gastos y certificados
            </BotonLink>
          )}
          {numeroVersion && (
            <BotonEnlace href={urlPdf(p.id, numeroVersion)} download>
              Descargar PDF
            </BotonEnlace>
          )}
        </div>
      </div>

      <nav className={propio.versiones} aria-label="Versiones">
        {p.versiones.map((x) => (
          <button
            key={x.numero}
            type="button"
            className={propio.version}
            aria-current={x.numero === numeroVersion ? "page" : undefined}
            onClick={() => elegir(x.numero)}
          >
            <strong>Versión {x.numero}</strong>
            <span className={propio.chip} data-estado={x.estado}>
              {ETIQUETA_ESTADO_VERSION[x.estado]}
            </span>
            <span className={estilos.suave}>{dinero(x.total, x.moneda)}</span>
          </button>
        ))}
      </nav>

      {version.isPending ? (
        <p role="status">Cargando la versión…</p>
      ) : !v ? (
        <p className={estilos.error}>{mensajeDeError(version.error)}</p>
      ) : (
        <>
          <div className={propio.grilla}>
            <EstadoDeVersion presupuesto={p} version={v} />
            <NuevaVersion presupuesto={p} version={v} alCrear={elegir} />
          </div>
          {v.estado === "borrador" ? (
            // `key` con la revisión: después de guardar, el editor arranca de lo guardado.
            <EditorVersion key={`${v.numero}-${v.revision}`} presupuesto={p} version={v} />
          ) : (
            <VistaVersion version={v} />
          )}
          {p.versiones.length > 1 && <Comparar presupuesto={p} actual={v.numero} />}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Estado: enviar, aprobar, rechazar

function textoOrigen(o: OrigenVersion) {
  const a = o.actualizacion;
  const como = !a
    ? "sin cambios de precios"
    : a.tipo === "porcentaje"
      ? `con los precios ${a.porcentaje >= 0 ? "aumentados" : "bajados"} un ${formato.format(Math.abs(a.porcentaje))} %`
      : `actualizada por ${a.serie} de ${a.desde} a ${a.hasta} (×${formatoFactor.format(o.factor)})`;
  return `Copia de la versión ${o.desde}, ${como}.`;
}

function EstadoDeVersion({
  presupuesto,
  version: v,
}: {
  presupuesto: PresupuestoDto;
  version: VersionDetalle;
}) {
  const cambiar = useCambiarEstadoVersion(presupuesto.id, presupuesto.proyecto.id, v.numero);
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [nota, setNota] = useState("");
  const [mensaje, setMensaje] = useState("");

  function pasarA(estado: EstadoVersion) {
    setMensaje("");
    cambiar.mutate(
      { revision: v.revision, estado, fecha, nota: nota || null },
      { onSuccess: () => setNota(""), onError: (e) => setMensaje(mensajeDeError(e)) },
    );
  }
  const enviar = (e: FormEvent) => e.preventDefault();

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-estado">
      <h2 id="titulo-estado">
        Versión {v.numero}{" "}
        <span className={propio.chip} data-estado={v.estado}>
          {ETIQUETA_ESTADO_VERSION[v.estado]}
        </span>
      </h2>
      <ul className={propio.listaSimple}>
        <li>
          Creada el {fechaCorta(diaDeInstante(v.creada_el))} por {v.creada_por}. Precios al{" "}
          {fechaCorta(v.fecha)}.
        </li>
        {v.origen && <li>{textoOrigen(v.origen)}</li>}
        {v.enviada_el && <li>Enviada al cliente el {fechaCorta(v.enviada_el)}.</li>}
        {v.respondida_el && (
          <li>
            {ETIQUETA_ESTADO_VERSION[v.estado]} el {fechaCorta(v.respondida_el)}
            {v.estado_por ? ` (cargado por ${v.estado_por})` : ""}
            {v.estado_nota ? `: ${v.estado_nota}` : "."}
          </li>
        )}
      </ul>
      {(v.estado === "borrador" || v.estado === "enviado") && (
        <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Estado de la versión">
          <div className={propio.fila}>
            <CampoTexto
              etiqueta="Fecha"
              type="date"
              value={fecha}
              max={hoyEnArgentina()}
              onChange={(e) => setFecha(e.target.value)}
            />
            {v.estado === "enviado" && (
              <CampoTexto
                etiqueta="Nota (opcional)"
                placeholder="Aprobado por WhatsApp, firmado en el estudio…"
                value={nota}
                maxLength={300}
                onChange={(e) => setNota(e.target.value)}
              />
            )}
          </div>
          <div className={estilos.acciones}>
            {v.estado === "borrador" ? (
              <Boton onClick={() => pasarA("enviado")} disabled={cambiar.isPending}>
                Marcar como enviada al cliente
              </Boton>
            ) : (
              <>
                <Boton onClick={() => pasarA("aprobado")} disabled={cambiar.isPending}>
                  El cliente la aprobó
                </Boton>
                <Boton variante="secundario" onClick={() => pasarA("rechazado")} disabled={cambiar.isPending}>
                  La rechazó
                </Boton>
                <Boton variante="fantasma" onClick={() => pasarA("borrador")} disabled={cambiar.isPending}>
                  Volver a borrador
                </Boton>
              </>
            )}
          </div>
          {v.estado === "borrador" && (
            <p className={estilos.suave}>
              Una vez enviada, la versión no se edita más: los cambios van en una versión nueva.
            </p>
          )}
          {mensaje && (
            <p className={estilos.error} role="alert">
              {mensaje}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Versión nueva (copia, por índice o por porcentaje)

type FormaActualizar = "ninguna" | SerieIndice | "porcentaje";

function NuevaVersion({
  presupuesto,
  version: v,
  alCrear,
}: {
  presupuesto: PresupuestoDto;
  version: VersionDetalle;
  alCrear: (numero: number) => void;
}) {
  const crear = useCrearVersion(presupuesto.id, presupuesto.proyecto.id);
  const indices = useIndices().data;
  const [forma, setForma] = useState<FormaActualizar>(v.moneda === "ARS" ? "ICC" : "porcentaje");
  const ultimo = (serie: SerieIndice) => indices?.valores.filter((x) => x.serie === serie).at(-1) ?? null;
  // Desde: el mes hasta el que ya se actualizó esta versión o, si no, el anterior a la fecha de sus precios
  // (los índices se publican con atraso).
  const [desde, setDesde] = useState(
    v.origen?.actualizacion?.tipo === "indice" ? v.origen.actualizacion.hasta : mesAnterior(v.fecha),
  );
  const [hasta, setHasta] = useState("");
  const [pct, setPct] = useState("");
  const [mensaje, setMensaje] = useState("");
  const serie = forma === "ICC" || forma === "CAC" ? forma : null;
  const hastaElegido = hasta || (serie ? (ultimo(serie)?.periodo ?? "") : "");

  function enviar(e: FormEvent) {
    e.preventDefault();
    let actualizacion: Actualizacion | null = null;
    if (serie) {
      if (!desde || !hastaElegido) return setMensaje("Elegí los dos meses del índice.");
      actualizacion = { tipo: "indice", serie, desde, hasta: hastaElegido };
    } else if (forma === "porcentaje") {
      const n = numero(pct);
      if (n === undefined || Number.isNaN(n)) return setMensaje("Escribí el porcentaje.");
      actualizacion = { tipo: "porcentaje", porcentaje: n };
    }
    setMensaje("");
    crear.mutate(
      { desde: v.numero, actualizacion },
      { onSuccess: (nueva) => alCrear(nueva.numero), onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-nueva-version">
      <h2 id="titulo-nueva-version">Nueva versión a partir de esta</h2>
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Nueva versión">
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Precios"
            value={forma}
            onChange={(e) => setForma(e.target.value as FormaActualizar)}
          >
            <option value="ninguna">Copiar sin cambios</option>
            {v.moneda === "ARS" &&
              SERIES_INDICE.map((s) => (
                <option key={s} value={s}>
                  Actualizar por {ETIQUETA_SERIE[s]}
                </option>
              ))}
            <option value="porcentaje">Actualizar por porcentaje</option>
          </CampoSelect>
          {serie && (
            <>
              <CampoTexto
                etiqueta="Desde el mes"
                type="month"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
              />
              <CampoTexto
                etiqueta="Hasta el mes"
                type="month"
                value={hastaElegido}
                onChange={(e) => setHasta(e.target.value)}
              />
            </>
          )}
          {forma === "porcentaje" && (
            <CampoTexto
              etiqueta="Porcentaje"
              inputMode="decimal"
              placeholder="8,5"
              value={pct}
              onChange={(e) => setPct(e.target.value)}
            />
          )}
        </div>
        {serie && (
          <p className={estilos.suave}>
            {ultimo(serie)
              ? `Último ${serie} cargado: ${ultimo(serie)!.periodo} (${formato.format(ultimo(serie)!.valor)}).`
              : `No hay valores del ${serie} cargados.`}{" "}
            <Link to="/panel/indices" className={estilos.enlace}>
              Cargar índices
            </Link>
          </p>
        )}
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={crear.isPending}>
            {crear.isPending ? "Creando…" : "Crear versión nueva"}
          </Boton>
        </div>
        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Editor del borrador

interface ItemForm {
  ref?: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: string;
  materiales: string;
  manoObra: string;
}
interface RubroForm {
  ref?: string;
  nombre: string;
  items: ItemForm[];
}

/** Un número escrito a la manera argentina ("1.500,50"); vacío es cero; NaN si no se entiende. */
const leer = (v: string) => numero(v) ?? 0;

const itemVacio = (): ItemForm => ({
  descripcion: "",
  unidad: "m2",
  cantidad: "",
  materiales: "",
  manoObra: "",
});

function EditorVersion({
  presupuesto,
  version: v,
}: {
  presupuesto: PresupuestoDto;
  version: VersionDetalle;
}) {
  const guardar = useGuardarVersion(presupuesto.id, presupuesto.proyecto.id, v.numero);
  const indices = useIndices().data;
  const [moneda, setMoneda] = useState<Moneda>(v.moneda);
  const [fecha, setFecha] = useState(v.fecha);
  const [tcFecha, setTcFecha] = useState(v.tipo_cambio?.fecha ?? "");
  const [tcValor, setTcValor] = useState(v.tipo_cambio ? textoNumero(v.tipo_cambio.ars_por_usd) : "");
  const [gg, setGg] = useState(textoNumero(v.gastos_generales_pct));
  const [iva, setIva] = useState(textoNumero(v.iva_pct));
  const [notas, setNotas] = useState(v.notas ?? "");
  const [rubros, setRubros] = useState<RubroForm[]>(() =>
    v.rubros.map((r) => ({
      ref: r.ref,
      nombre: r.nombre,
      items: r.items.map((i) => ({
        ref: i.ref,
        descripcion: i.descripcion,
        unidad: i.unidad,
        cantidad: textoNumero(i.cantidad),
        materiales: textoNumero(i.precio_materiales),
        manoObra: textoNumero(i.precio_mano_obra),
      })),
    })),
  );
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [cambios, setCambios] = useState(false);

  const tipoCambio = tcFecha && leer(tcValor) > 0 ? { fecha: tcFecha, ars_por_usd: leer(tcValor) } : null;
  const contenido: ContenidoVersion = {
    moneda,
    fecha,
    tipo_cambio: tipoCambio,
    gastos_generales_pct: leer(gg),
    iva_pct: leer(iva),
    notas: notas || null,
    rubros: rubros.map((r) => ({
      ...(r.ref ? { ref: r.ref } : {}),
      nombre: r.nombre,
      items: r.items.map((i) => ({
        ...(i.ref ? { ref: i.ref } : {}),
        descripcion: i.descripcion,
        unidad: i.unidad,
        cantidad: leer(i.cantidad),
        precio_materiales: leer(i.materiales),
        precio_mano_obra: leer(i.manoObra),
      })),
    })),
  };
  const sano = (n: number) => (Number.isFinite(n) ? n : 0);
  const calculo = calcularPresupuesto({
    ...contenido,
    gastos_generales_pct: sano(contenido.gastos_generales_pct),
    iva_pct: sano(contenido.iva_pct),
    rubros: contenido.rubros.map((r) => ({
      ...r,
      items: r.items.map((i) => ({
        ...i,
        cantidad: sano(i.cantidad),
        precio_materiales: sano(i.precio_materiales),
        precio_mano_obra: sano(i.precio_mano_obra),
      })),
    })),
  });

  const cambiarRubros = (f: (rs: RubroForm[]) => RubroForm[]) => {
    setRubros(f);
    setCambios(true);
  };
  const cambiarItem = (ir: number, ii: number, cambio: Partial<ItemForm>) =>
    cambiarRubros((rs) =>
      rs.map((r, i) =>
        i !== ir ? r : { ...r, items: r.items.map((it, j) => (j === ii ? { ...it, ...cambio } : it)) },
      ),
    );
  const con =
    <T,>(set: (x: T) => void) =>
    (x: T) => {
      set(x);
      setCambios(true);
    };

  function problemas(): string | null {
    const numeros = [contenido.gastos_generales_pct, contenido.iva_pct];
    if (numeros.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      return "Los porcentajes van de 0 a 100.";
    }
    if (tcValor && !tipoCambio) return "Completá la fecha y el valor del tipo de cambio.";
    for (const [ir, r] of contenido.rubros.entries()) {
      if (!r.nombre.trim()) return `Poné nombre al rubro ${ir + 1}.`;
      for (const [ii, i] of r.items.entries()) {
        if (!i.descripcion.trim()) return `Falta la descripción del ítem ${ir + 1}.${ii + 1}.`;
        if ([i.cantidad, i.precio_materiales, i.precio_mano_obra].some((n) => !Number.isFinite(n) || n < 0)) {
          return `Revisá los números del ítem ${ir + 1}.${ii + 1}.`;
        }
      }
    }
    return null;
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const error = problemas();
    if (error) return setMensaje({ ok: false, texto: error });
    setMensaje(null);
    guardar.mutate(
      { revision: v.revision, ...contenido },
      { onError: (err) => setMensaje({ ok: false, texto: mensajeDeError(err) }) },
    );
  }

  const ultimoTc = indices?.tipos_cambio.at(-1);

  return (
    <form onSubmit={enviar} noValidate aria-label="Editar borrador">
      <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-condiciones">
        <h2 id="titulo-condiciones">Condiciones</h2>
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Moneda"
            value={moneda}
            onChange={(e) => con(setMoneda)(e.target.value as Moneda)}
          >
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m === "ARS" ? "Pesos" : "Dólares"}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Precios al"
            type="date"
            value={fecha}
            onChange={(e) => con(setFecha)(e.target.value)}
          />
          <CampoTexto
            etiqueta="Gastos generales y beneficio (%)"
            inputMode="decimal"
            placeholder="0"
            value={gg}
            onChange={(e) => con(setGg)(e.target.value)}
          />
          <CampoTexto
            etiqueta="IVA (%)"
            inputMode="decimal"
            placeholder="0"
            value={iva}
            onChange={(e) => con(setIva)(e.target.value)}
          />
        </div>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Tipo de cambio: $ por dólar"
            inputMode="decimal"
            value={tcValor}
            onChange={(e) => con(setTcValor)(e.target.value)}
          />
          <CampoTexto
            etiqueta="Tipo de cambio: fecha"
            type="date"
            value={tcFecha}
            onChange={(e) => con(setTcFecha)(e.target.value)}
          />
          {ultimoTc && (
            <div className={propio.alPie}>
              <Boton
                variante="fantasma"
                tamano="chico"
                onClick={() => {
                  setTcFecha(ultimoTc.fecha);
                  setTcValor(textoNumero(ultimoTc.ars_por_usd));
                  setCambios(true);
                }}
              >
                Usar el último cargado ({fechaCorta(ultimoTc.fecha)})
              </Boton>
            </div>
          )}
        </div>
        <CampoAreaTexto
          etiqueta="Notas para el cliente (salen en el PDF)"
          value={notas}
          maxLength={2000}
          rows={2}
          onChange={(e) => con(setNotas)(e.target.value)}
        />
      </section>

      {rubros.map((r, ir) => (
        <section
          key={r.ref ?? `nuevo-${ir}`}
          className={`${estilos.tarjeta} ${propio.seccion} ${propio.rubro}`}
          aria-label={`Rubro ${ir + 1}`}
        >
          <div className={propio.cabeceraRubro}>
            <span className={propio.numeroRubro}>{ir + 1}</span>
            <input
              className={propio.control}
              aria-label={`Nombre del rubro ${ir + 1}`}
              value={r.nombre}
              maxLength={120}
              onChange={(e) =>
                cambiarRubros((rs) => rs.map((x, i) => (i === ir ? { ...x, nombre: e.target.value } : x)))
              }
            />
            <strong>{dinero(calculo.rubros[ir]?.total ?? 0, moneda)}</strong>
            <Boton
              variante="fantasma"
              tamano="chico"
              aria-label={`Quitar el rubro ${r.nombre || ir + 1}`}
              onClick={() => cambiarRubros((rs) => rs.filter((_, i) => i !== ir))}
            >
              Quitar rubro
            </Boton>
          </div>
          <Tabla titulo={`Ítems de ${r.nombre || `rubro ${ir + 1}`}`}>
            <thead>
              <tr>
                <th>Ítem</th>
                <th>Descripción</th>
                <th>Unidad</th>
                <th>Cantidad</th>
                <th>Materiales (unit.)</th>
                <th>Mano de obra (unit.)</th>
                <th>Subtotal</th>
                <th>
                  <span className="solo-lectores">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((i, ii) => {
                const n = `${ir + 1}.${ii + 1}`;
                return (
                  <tr key={i.ref ?? `nuevo-${ii}`}>
                    <td className={estilos.suave}>{n}</td>
                    <td>
                      <input
                        className={`${propio.control} ${propio.descripcion}`}
                        aria-label={`Descripción del ítem ${n}`}
                        value={i.descripcion}
                        maxLength={200}
                        onChange={(e) => cambiarItem(ir, ii, { descripcion: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className={propio.control}
                        aria-label={`Unidad del ítem ${n}`}
                        value={i.unidad}
                        onChange={(e) => cambiarItem(ir, ii, { unidad: e.target.value as Unidad })}
                      >
                        {UNIDADES.map((u) => (
                          <option key={u} value={u}>
                            {ETIQUETA_UNIDAD[u]}
                          </option>
                        ))}
                      </select>
                    </td>
                    {(
                      [
                        ["cantidad", "Cantidad"],
                        ["materiales", "Materiales"],
                        ["manoObra", "Mano de obra"],
                      ] as const
                    ).map(([campo, etiqueta]) => (
                      <td key={campo}>
                        <input
                          className={`${propio.control} ${propio.importe}`}
                          aria-label={`${etiqueta} del ítem ${n}`}
                          inputMode="decimal"
                          placeholder="0"
                          value={i[campo]}
                          aria-invalid={Number.isNaN(leer(i[campo])) || undefined}
                          onChange={(e) => cambiarItem(ir, ii, { [campo]: e.target.value })}
                        />
                      </td>
                    ))}
                    <td className={estilos.numero}>
                      {textoImporte(calculo.rubros[ir]?.items[ii]?.subtotal ?? 0)}
                    </td>
                    <td>
                      <Boton
                        variante="fantasma"
                        tamano="chico"
                        aria-label={`Quitar el ítem ${n}`}
                        onClick={() =>
                          cambiarRubros((rs) =>
                            rs.map((x, k) =>
                              k === ir ? { ...x, items: x.items.filter((_, j) => j !== ii) } : x,
                            ),
                          )
                        }
                      >
                        Quitar
                      </Boton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Tabla>
          <div className={estilos.acciones}>
            <Boton
              variante="secundario"
              tamano="chico"
              onClick={() =>
                cambiarRubros((rs) =>
                  rs.map((x, k) => (k === ir ? { ...x, items: [...x.items, itemVacio()] } : x)),
                )
              }
            >
              Agregar ítem
            </Boton>
          </div>
        </section>
      ))}

      <div className={estilos.acciones}>
        <Boton
          variante="secundario"
          onClick={() => cambiarRubros((rs) => [...rs, { nombre: "", items: [itemVacio()] }])}
        >
          Agregar rubro
        </Boton>
      </div>

      <div className={propio.barraGuardar}>
        <Totales totales={calculo.totales} moneda={moneda} gg={leer(gg)} iva={leer(iva)} />
        <div className={estilos.acciones}>
          {cambios && <span className={estilos.suave}>Hay cambios sin guardar.</span>}
          <Boton type="submit" disabled={guardar.isPending}>
            {guardar.isPending ? "Guardando…" : "Guardar borrador"}
          </Boton>
        </div>
        {mensaje && (
          <p className={mensaje.ok ? estilos.exito : estilos.error} role="alert">
            {mensaje.texto}
          </p>
        )}
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Vista de una versión cerrada

function VistaVersion({ version: v }: { version: VersionDetalle }) {
  return (
    <>
      {v.rubros.map((r, ir) => (
        <RubroLectura key={r.ref} rubro={r} indice={ir} moneda={v.moneda} />
      ))}
      <div className={propio.barraGuardar}>
        <Totales totales={v.totales} moneda={v.moneda} gg={v.gastos_generales_pct} iva={v.iva_pct} />
        {v.tipo_cambio && (
          <p className={estilos.suave}>
            Tipo de cambio: $ {formato.format(v.tipo_cambio.ars_por_usd)} por dólar al{" "}
            {fechaCorta(v.tipo_cambio.fecha)}.
          </p>
        )}
        {v.notas && <p>{v.notas}</p>}
      </div>
    </>
  );
}

function RubroLectura({
  rubro: r,
  indice,
  moneda,
}: {
  rubro: RubroCalculado;
  indice: number;
  moneda: Moneda;
}) {
  return (
    <section
      className={`${estilos.tarjeta} ${propio.seccion} ${propio.rubro}`}
      aria-label={`Rubro ${indice + 1}`}
    >
      <div className={propio.cabeceraRubro}>
        <span className={propio.numeroRubro}>{indice + 1}</span>
        <h2>{r.nombre}</h2>
        <span className={estilos.suave}>{formato.format(r.incidencia)} % del costo</span>
        <strong>{dinero(r.total, moneda)}</strong>
      </div>
      <Tabla titulo={`Ítems de ${r.nombre}`}>
        <thead>
          <tr>
            <th>Ítem</th>
            <th>Descripción</th>
            <th>Unidad</th>
            <th>Cantidad</th>
            <th>Precio unitario</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          {r.items.map((i, ii) => (
            <tr key={i.ref}>
              <td className={estilos.suave}>
                {indice + 1}.{ii + 1}
              </td>
              <td>{i.descripcion}</td>
              <td>{ETIQUETA_UNIDAD[i.unidad]}</td>
              <td className={estilos.numero}>{formato.format(i.cantidad)}</td>
              <td className={estilos.numero}>{textoImporte(i.precio_unitario)}</td>
              <td className={estilos.numero}>{textoImporte(i.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </Tabla>
    </section>
  );
}

function Totales({
  totales: t,
  moneda,
  gg,
  iva,
}: {
  totales: TotalesVersion;
  moneda: Moneda;
  gg: number;
  iva: number;
}) {
  return (
    <dl className={propio.totalesPresupuesto} aria-label="Totales del presupuesto">
      <div>
        <dt>Materiales</dt>
        <dd>{dinero(t.materiales, moneda)}</dd>
      </div>
      <div>
        <dt>Mano de obra</dt>
        <dd>{dinero(t.mano_obra, moneda)}</dd>
      </div>
      <div>
        <dt>Costo directo</dt>
        <dd>{dinero(t.costo_directo, moneda)}</dd>
      </div>
      <div>
        <dt>Gastos gen. y beneficio ({formato.format(Number.isFinite(gg) ? gg : 0)} %)</dt>
        <dd>{dinero(t.gastos_generales, moneda)}</dd>
      </div>
      <div>
        <dt>IVA ({formato.format(Number.isFinite(iva) ? iva : 0)} %)</dt>
        <dd>{dinero(t.iva, moneda)}</dd>
      </div>
      <div className={propio.total}>
        <dt>Total</dt>
        <dd>
          {dinero(t.total, moneda)}
          {t.equivalente && <span className={estilos.suave}> · {textoDinero(t.equivalente)}</span>}
        </dd>
      </div>
    </dl>
  );
}

// ---------------------------------------------------------------------------
// Comparación entre versiones

function Comparar({ presupuesto, actual }: { presupuesto: PresupuestoDto; actual: number }) {
  const otras = presupuesto.versiones.filter((x) => x.numero !== actual);
  // Por defecto, contra la versión anterior (o la más nueva de las otras).
  const [contra, setContra] = useState<number>((otras.find((x) => x.numero < actual) ?? otras[0])!.numero);
  const elegida = otras.some((x) => x.numero === contra) ? contra : otras[0]!.numero;
  const { data: c, isPending, error } = useComparacion(presupuesto.id, elegida, actual);
  const signo = (n: number) => (n > 0 ? "sube" : n < 0 ? "baja" : undefined);

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-comparar">
      <h2 id="titulo-comparar">Comparar versiones</h2>
      <div className={propio.fila}>
        <CampoSelect
          etiqueta={`Comparar la versión ${actual} con`}
          value={elegida}
          onChange={(e) => setContra(Number(e.target.value))}
        >
          {otras.map((x) => (
            <option key={x.numero} value={x.numero}>
              Versión {x.numero} ({ETIQUETA_ESTADO_VERSION[x.estado].toLowerCase()})
            </option>
          ))}
        </CampoSelect>
      </div>
      {isPending ? (
        <p role="status">Comparando…</p>
      ) : !c ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : (
        <>
          {c.conversion && (
            <p className={estilos.suave}>
              La versión {c.a.numero} está en otra moneda: se pasó con ${" "}
              {formato.format(c.conversion.ars_por_usd)} por dólar ({fechaCorta(c.conversion.fecha)}).
            </p>
          )}
          <Tabla titulo={`Versión ${c.a.numero} contra versión ${c.b.numero}`}>
            <thead>
              <tr>
                <th>Rubro / ítem</th>
                <th>Versión {c.a.numero}</th>
                <th>Versión {c.b.numero}</th>
                <th>Diferencia</th>
                <th>Variación</th>
              </tr>
            </thead>
            <tbody>
              {c.rubros.map((r) => (
                <FilasRubroComparado key={r.ref} rubro={r} moneda={c.moneda} signo={signo} />
              ))}
              <tr className={propio.filaTotal}>
                <th scope="row">Total</th>
                <td className={estilos.numero}>{dinero(c.totales.a, c.moneda)}</td>
                <td className={estilos.numero}>{dinero(c.totales.b, c.moneda)}</td>
                <td className={estilos.numero} data-signo={signo(c.totales.diferencia)}>
                  {dinero(c.totales.diferencia, c.moneda)}
                </td>
                <td className={estilos.numero} data-signo={signo(c.totales.diferencia)}>
                  {porcentaje(c.totales.variacion_pct)}
                </td>
              </tr>
            </tbody>
          </Tabla>
        </>
      )}
    </section>
  );
}

function FilasRubroComparado({
  rubro: r,
  moneda,
  signo,
}: {
  rubro: import("@asociados/shared").Comparacion["rubros"][number];
  moneda: Moneda;
  signo: (n: number) => string | undefined;
}) {
  const monto = (n: number | null) => (n === null ? "—" : dinero(n, moneda));
  // Solo los ítems que cambiaron, para que la tabla se lea rápido.
  const cambiados = r.items.filter((i) => i.diferencia !== 0 || !i.a || !i.b);
  return (
    <>
      <tr className={propio.filaRubro}>
        <th scope="row">
          {r.nombre}
          {!r.a && " (nuevo)"}
          {!r.b && " (quitado)"}
        </th>
        <td className={estilos.numero}>{monto(r.a)}</td>
        <td className={estilos.numero}>{monto(r.b)}</td>
        <td className={estilos.numero} data-signo={signo(r.diferencia)}>
          {dinero(r.diferencia, moneda)}
        </td>
        <td className={estilos.numero} data-signo={signo(r.diferencia)}>
          {porcentaje(r.variacion_pct)}
        </td>
      </tr>
      {cambiados.map((i) => (
        <tr key={i.ref} className={propio.filaItem}>
          <td>
            {i.descripcion}
            {!i.a && " (nuevo)"}
            {!i.b && " (quitado)"}
          </td>
          <td className={estilos.numero}>
            {i.a
              ? `${formato.format(i.a.cantidad)} ${ETIQUETA_UNIDAD[i.unidad]} × ${textoImporte(i.a.precio_unitario)}`
              : "—"}
          </td>
          <td className={estilos.numero}>
            {i.b
              ? `${formato.format(i.b.cantidad)} ${ETIQUETA_UNIDAD[i.unidad]} × ${textoImporte(i.b.precio_unitario)}`
              : "—"}
          </td>
          <td className={estilos.numero} data-signo={signo(i.diferencia)}>
            {dinero(i.diferencia, moneda)}
          </td>
          <td />
        </tr>
      ))}
    </>
  );
}
