import {
  ATRASO_SUGERIDO,
  DatosContratoSchema,
  ETIQUETA_INDICE_ALQUILER,
  ETIQUETA_REGIMEN,
  INDICES_ALQUILER,
  MONEDAS,
  REGIMENES_ALQUILER,
  sumarDias,
  sumarMeses,
  type AjusteAlquiler,
  type DetalleContrato,
  type IndiceAlquiler,
  type Moneda,
  type RegimenAlquiler,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto, Casilla } from "../../componentes/Campo";
import { useContrato, useCrearContrato, useGuardarContrato } from "../../datos/alquileres";
import { mensajeDeError } from "../../datos/api";
import { usePropiedades } from "../../datos/propiedades";
import { numero } from "../formularioPropiedad";
import { hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import alq from "../alquileres/Alquileres.module.css";
import propio from "./Proyectos.module.css";

export function EditarContrato() {
  const { id } = useParams();
  const numeroId = id ? Number(id) : null;
  const { data, isPending, error } = useContrato(numeroId);
  if (numeroId !== null && isPending) return <p role="status">Cargando…</p>;
  if (numeroId !== null && !data) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/alquileres">Volver al listado</Link>
      </p>
    );
  }
  return <Formulario key={numeroId ?? "nuevo"} detalle={data} />;
}

type ClaveParte = "locador" | "locatario" | "garante";
interface Parte {
  nombre: string;
  telefono: string;
  email: string;
}

/** El formulario trabaja con texto; al guardar se convierte y se valida con el mismo esquema que la API. */
interface Borrador {
  propiedad_id: string;
  inmueble: string;
  locador: Parte;
  locatario: Parte;
  con_garante: boolean;
  garante: Parte;
  inicio_el: string;
  fin_el: string;
  moneda: Moneda;
  monto_inicial: string;
  dia_de_pago: string;
  regimen: RegimenAlquiler;
  indice: IndiceAlquiler;
  frecuencia_meses: string;
  atraso_meses: string;
  porcentaje: string;
  notas: string;
}

const vacia: Parte = { nombre: "", telefono: "", email: "" };
const aParte = (p: { nombre: string; telefono: string | null; email: string | null } | null): Parte =>
  p ? { nombre: p.nombre, telefono: p.telefono ?? "", email: p.email ?? "" } : { ...vacia };

function aBorrador(d?: DetalleContrato): Borrador {
  if (!d) {
    const inicio = `${hoyEnArgentina().slice(0, 8)}01`;
    return {
      propiedad_id: "",
      inmueble: "",
      locador: { ...vacia },
      locatario: { ...vacia },
      con_garante: false,
      garante: { ...vacia },
      inicio_el: inicio,
      fin_el: sumarDias(sumarMeses(inicio, 24), -1),
      moneda: "ARS",
      monto_inicial: "",
      dia_de_pago: "10",
      regimen: "dnu_70_2023",
      indice: "IPC",
      frecuencia_meses: "3",
      atraso_meses: String(ATRASO_SUGERIDO.IPC),
      porcentaje: "",
      notas: "",
    };
  }
  const c = d.contrato.datos;
  const a = c.ajuste;
  return {
    propiedad_id: c.propiedad_id ? String(c.propiedad_id) : "",
    inmueble: c.inmueble,
    locador: aParte(c.locador),
    locatario: aParte(c.locatario),
    con_garante: c.garante !== null,
    garante: aParte(c.garante),
    inicio_el: c.inicio_el,
    fin_el: c.fin_el,
    moneda: c.moneda,
    monto_inicial: String(c.monto_inicial),
    dia_de_pago: String(c.dia_de_pago),
    regimen: c.regimen,
    indice: a.indice,
    frecuencia_meses: a.indice === "ninguno" ? "3" : String(a.frecuencia_meses),
    atraso_meses: a.indice === "ICL" || a.indice === "IPC" ? String(a.atraso_meses) : "0",
    porcentaje: a.indice === "fijo" ? String(a.porcentaje) : "",
    notas: c.notas ?? "",
  };
}

function ajusteDe(b: Borrador): AjusteAlquiler | Record<string, unknown> {
  const frecuencia_meses = Number(b.frecuencia_meses);
  if (b.indice === "ninguno") return { indice: "ninguno" };
  if (b.indice === "fijo")
    return { indice: "fijo", frecuencia_meses, porcentaje: numero(b.porcentaje) ?? NaN };
  return { indice: b.indice, frecuencia_meses, atraso_meses: Number(b.atraso_meses) };
}

function Formulario({ detalle }: { detalle?: DetalleContrato }) {
  const [b, setB] = useState<Borrador>(() => aBorrador(detalle));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const alquileres = (usePropiedades().data ?? []).filter((p) => p.operacion === "alquiler");
  const crear = useCrearContrato();
  const editar = useGuardarContrato(detalle?.contrato.id ?? 0);
  const guardando = crear.isPending || editar.isPending;
  const navegar = useNavigate();
  const ley = b.regimen === "ley_27551";

  const poner = (cambio: Partial<Borrador>) => {
    setB((x) => ({ ...x, ...cambio }));
    setErrores({});
  };
  const texto =
    (campo: keyof Borrador) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      poner({ [campo]: e.target.value });
  const parte = (quien: ClaveParte, campo: keyof Parte) => (e: ChangeEvent<HTMLInputElement>) =>
    poner({ [quien]: { ...b[quien], [campo]: e.target.value } });

  function cambiarRegimen(regimen: RegimenAlquiler) {
    // La Ley 27.551 fija el ajuste: anual por ICL con el valor del día.
    poner(
      regimen === "ley_27551"
        ? { regimen, indice: "ICL", frecuencia_meses: "12", atraso_meses: "0" }
        : { regimen },
    );
  }
  function cambiarIndice(indice: IndiceAlquiler) {
    poner(
      indice === "ICL" || indice === "IPC"
        ? { indice, atraso_meses: String(ATRASO_SUGERIDO[indice]) }
        : { indice },
    );
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso("");
    const r = DatosContratoSchema.safeParse({
      propiedad_id: b.propiedad_id ? Number(b.propiedad_id) : null,
      inmueble: b.inmueble,
      locador: b.locador,
      locatario: b.locatario,
      garante: b.con_garante ? b.garante : null,
      inicio_el: b.inicio_el,
      fin_el: b.fin_el,
      moneda: b.moneda,
      monto_inicial: numero(b.monto_inicial) ?? NaN,
      dia_de_pago: Number(b.dia_de_pago),
      regimen: b.regimen,
      ajuste: ajusteDe(b),
      notas: b.notas,
    });
    if (!r.success) {
      const nuevos: Record<string, string> = {};
      for (const issue of r.error.issues) {
        const campo = issue.path.slice(0, 2).join(".");
        const clave = issue.path[0] === "ajuste" ? "ajuste" : campo;
        nuevos[clave] ??=
          issue.message.startsWith("Invalid") || issue.message.startsWith("Too")
            ? "Revisá este dato."
            : issue.message;
      }
      setErrores(nuevos);
      setAviso("Hay datos para revisar.");
      return;
    }
    const alGuardar = (d: DetalleContrato) =>
      void navegar(`/panel/alquileres/${d.contrato.id}`, { replace: !detalle });
    const alFallar = (err: unknown) => setAviso(mensajeDeError(err));
    if (detalle) {
      editar.mutate(
        { revision: detalle.contrato.revision, contrato: r.data },
        { onSuccess: alGuardar, onError: alFallar },
      );
    } else {
      crear.mutate(r.data, { onSuccess: alGuardar, onError: alFallar });
    }
  }

  const camposParte = (quien: ClaveParte, titulo: string) => (
    <fieldset className={`${propio.fila} ${alq.parte}`}>
      <legend className="solo-lectores">{titulo}</legend>
      <CampoTexto
        etiqueta={`${titulo}: nombre`}
        value={b[quien].nombre}
        onChange={parte(quien, "nombre")}
        maxLength={120}
        error={errores[`${quien}.nombre`]}
      />
      <CampoTexto
        etiqueta={`${titulo}: teléfono`}
        type="tel"
        value={b[quien].telefono}
        onChange={parte(quien, "telefono")}
        maxLength={30}
        error={errores[`${quien}.telefono`]}
      />
      <CampoTexto
        etiqueta={`${titulo}: email`}
        type="email"
        value={b[quien].email}
        onChange={parte(quien, "email")}
        maxLength={200}
        error={errores[`${quien}.email`]}
      />
    </fieldset>
  );

  const volver = detalle ? `/panel/alquileres/${detalle.contrato.id}` : "/panel/alquileres";
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{detalle ? "Editar contrato" : "Nuevo contrato de alquiler"}</h1>
          <p>
            {detalle
              ? detalle.contrato.datos.inmueble
              : "Con el índice y la frecuencia, el sistema calcula cada ajuste y avisa antes."}
          </p>
        </div>
        <BotonLink to={volver} variante="secundario">
          Volver
        </BotonLink>
      </div>

      <form className={`${estilos.tarjeta} ${propio.formulario}`} onSubmit={enviar} noValidate>
        <h2>Inmueble</h2>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Dirección del inmueble"
            value={b.inmueble}
            onChange={texto("inmueble")}
            maxLength={200}
            error={errores.inmueble}
          />
          <CampoSelect
            etiqueta="Propiedad publicada (opcional)"
            value={b.propiedad_id}
            onChange={texto("propiedad_id")}
            error={errores.propiedad_id}
          >
            <option value="">Ninguna</option>
            {alquileres.map((p) => (
              <option key={p.id} value={p.id}>
                {p.titulo}
              </option>
            ))}
          </CampoSelect>
        </div>

        <h2>Partes</h2>
        {camposParte("locador", "Locador")}
        {camposParte("locatario", "Locatario")}
        <Casilla
          etiqueta="Tiene garante"
          checked={b.con_garante}
          onChange={(e) => poner({ con_garante: e.target.checked })}
        />
        {b.con_garante && camposParte("garante", "Garante")}

        <h2>Plazo y monto</h2>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Empieza el"
            type="date"
            value={b.inicio_el}
            onChange={texto("inicio_el")}
            error={errores.inicio_el}
          />
          <CampoTexto
            etiqueta="Termina el"
            type="date"
            value={b.fin_el}
            onChange={texto("fin_el")}
            error={errores.fin_el}
          />
          <CampoSelect etiqueta="Moneda" value={b.moneda} onChange={texto("moneda")}>
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m === "USD" ? "Dólares (US$)" : "Pesos ($)"}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Alquiler inicial por mes"
            inputMode="decimal"
            value={b.monto_inicial}
            onChange={texto("monto_inicial")}
            error={errores.monto_inicial}
          />
          <CampoTexto
            etiqueta="Día de pago"
            type="number"
            min={1}
            max={28}
            value={b.dia_de_pago}
            onChange={texto("dia_de_pago")}
            ayuda="Del 1 al 28."
            error={errores.dia_de_pago}
          />
        </div>

        <h2>Ajuste</h2>
        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Régimen"
            value={b.regimen}
            onChange={(e) => cambiarRegimen(e.target.value as RegimenAlquiler)}
          >
            {REGIMENES_ALQUILER.map((r) => (
              <option key={r} value={r}>
                {ETIQUETA_REGIMEN[r]}
              </option>
            ))}
          </CampoSelect>
          <CampoSelect
            etiqueta="Índice"
            value={b.indice}
            disabled={ley}
            onChange={(e) => cambiarIndice(e.target.value as IndiceAlquiler)}
            error={errores.ajuste}
          >
            {INDICES_ALQUILER.map((i) => (
              <option key={i} value={i}>
                {ETIQUETA_INDICE_ALQUILER[i]}
              </option>
            ))}
          </CampoSelect>
          {b.indice !== "ninguno" && (
            <CampoTexto
              etiqueta="Cada cuántos meses"
              type="number"
              min={1}
              max={12}
              disabled={ley}
              value={b.frecuencia_meses}
              onChange={texto("frecuencia_meses")}
            />
          )}
          {(b.indice === "ICL" || b.indice === "IPC") && (
            <CampoSelect
              etiqueta="Meses de atraso del índice"
              value={b.atraso_meses}
              disabled={ley}
              onChange={texto("atraso_meses")}
              ayuda={
                b.indice === "IPC"
                  ? "Con 2, el ajuste del 1/4 usa la variación de noviembre a febrero (el IPC sale a mitad de mes)."
                  : "Con 0 se usa el ICL del mes del ajuste (se carga el valor del día 1)."
              }
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </CampoSelect>
          )}
          {b.indice === "fijo" && (
            <CampoTexto
              etiqueta="Porcentaje por ajuste"
              inputMode="decimal"
              value={b.porcentaje}
              onChange={texto("porcentaje")}
              ayuda="Por ejemplo 8 para +8 % en cada ajuste."
            />
          )}
        </div>

        <CampoAreaTexto
          etiqueta="Notas"
          value={b.notas}
          onChange={texto("notas")}
          rows={3}
          maxLength={2000}
        />

        <div className={estilos.acciones}>
          <Boton type="submit" disabled={guardando}>
            {guardando ? "Guardando…" : detalle ? "Guardar cambios" : "Crear contrato"}
          </Boton>
        </div>
        {aviso && (
          <p className={estilos.error} role="alert">
            {aviso}
          </p>
        )}
      </form>
    </>
  );
}
