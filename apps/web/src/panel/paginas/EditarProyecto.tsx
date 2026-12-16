import {
  ESTADOS_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_TIPO_OBRA,
  MONEDAS,
  ProyectoEntradaSchema,
  TIPOS_OBRA,
  type EstadoProyecto,
  type Moneda,
  type ProyectoDetalle,
  type TipoObra,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { usePropiedades } from "../../datos/propiedades";
import { useContactos, useCrearProyecto, useEditarProyecto, useProyecto } from "../../datos/proyectos";
import { useLoteo } from "../../modulos/loteo/useLoteo";
import { numero } from "../formularioPropiedad";
import estilos from "../Panel.module.css";
import { FormularioContacto } from "./Contactos";
import propio from "./Proyectos.module.css";

export function EditarProyecto() {
  const { id } = useParams();
  const numeroId = id ? Number(id) : null;
  const { data, isPending, error } = useProyecto(numeroId);
  if (numeroId !== null && isPending) return <p role="status">Cargando…</p>;
  if (numeroId !== null && !data) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver al listado</Link>
      </p>
    );
  }
  return <Formulario key={numeroId ?? "nuevo"} proyecto={data} />;
}

/** El formulario trabaja con texto; recién al guardar se convierte y se valida con el mismo esquema que la API. */
interface Borrador {
  nombre: string;
  cliente_id: string;
  donde: "lote" | "direccion";
  propiedad_id: string;
  lote_id: string;
  direccion: string;
  localidad: string;
  tipo_obra: TipoObra;
  superficie: string;
  estado: EstadoProyecto;
  honorario: string;
  moneda: Moneda;
  notas: string;
}

function aBorrador(p?: ProyectoDetalle): Borrador {
  const u = p?.ubicacion;
  return {
    nombre: p?.nombre ?? "",
    cliente_id: p ? String(p.cliente.id) : "",
    donde: u?.tipo ?? "direccion",
    propiedad_id: u?.tipo === "lote" ? String(u.propiedad_id) : "",
    lote_id: u?.tipo === "lote" ? u.lote_id : "",
    direccion: u?.tipo === "direccion" ? u.direccion : "",
    localidad: u?.tipo === "direccion" ? u.localidad : "Gualeguaychú",
    tipo_obra: p?.tipo_obra ?? "vivienda",
    superficie: p?.superficie_m2 ? String(p.superficie_m2).replace(".", ",") : "",
    estado: p?.estado ?? "activo",
    honorario: p?.honorario_total ? String(p.honorario_total.monto).replace(".", ",") : "",
    moneda: p?.honorario_total?.moneda ?? "USD",
    notas: p?.notas ?? "",
  };
}

const MENSAJES: Record<string, string> = {
  nombre: "Escribí un nombre para el proyecto.",
  cliente_id: "Elegí el cliente.",
  ubicacion: "Completá la ubicación.",
  superficie_m2: "Revisá la superficie.",
  honorario_total: "Revisá el honorario total.",
};

function Formulario({ proyecto }: { proyecto?: ProyectoDetalle }) {
  const [b, setB] = useState<Borrador>(() => aBorrador(proyecto));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const contactos = useContactos();
  const loteos = (usePropiedades().data ?? []).filter((p) => p.operacion === "loteo");
  const crear = useCrearProyecto();
  const editar = useEditarProyecto(proyecto?.id ?? 0);
  const guardar = proyecto ? editar : crear;
  const navegar = useNavigate();
  const clientes = (contactos.data ?? []).filter((c) => c.tipo === "cliente");

  const poner = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) => {
    setB((x) => ({ ...x, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo === "superficie" ? "superficie_m2" : campo]: "" }));
  };
  const alEscribir =
    (campo: keyof Borrador) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      poner(campo, e.target.value as never);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso("");
    const superficie = numero(b.superficie);
    const honorario = numero(b.honorario);
    const r = ProyectoEntradaSchema.safeParse({
      nombre: b.nombre,
      cliente_id: Number(b.cliente_id) || 0,
      ubicacion:
        b.donde === "lote"
          ? { tipo: "lote", propiedad_id: Number(b.propiedad_id) || 0, lote_id: b.lote_id }
          : { tipo: "direccion", direccion: b.direccion, localidad: b.localidad },
      tipo_obra: b.tipo_obra,
      superficie_m2: b.superficie.trim() ? (superficie ?? Number.NaN) : null,
      estado: b.estado,
      honorario_total: b.honorario.trim() ? { monto: honorario ?? Number.NaN, moneda: b.moneda } : null,
      notas: b.notas,
    });
    if (!r.success) {
      const nuevos: Record<string, string> = {};
      for (const issue of r.error.issues) {
        const campo = String(issue.path[0]);
        nuevos[campo] = MENSAJES[campo] ?? "Revisá este dato.";
      }
      setErrores(nuevos);
      setAviso("Hay datos para revisar.");
      return;
    }
    const alGuardar = (p: ProyectoDetalle) =>
      void navegar(`/panel/proyectos/${p.id}`, { replace: !proyecto });
    const alFallar = (err: unknown) => setAviso(mensajeDeError(err));
    if (proyecto) {
      editar.mutate({ ...r.data, version: proyecto.version }, { onSuccess: alGuardar, onError: alFallar });
    } else {
      crear.mutate(r.data, { onSuccess: alGuardar, onError: alFallar });
    }
  }

  const volver = proyecto ? `/panel/proyectos/${proyecto.id}` : "/panel/proyectos";
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{proyecto ? "Editar datos del proyecto" : "Nuevo proyecto"}</h1>
          <p>
            {proyecto
              ? proyecto.nombre
              : "Al crearlo se arman las seis etapas del encargo, todas pendientes."}
          </p>
        </div>
        <BotonLink to={volver} variante="secundario">
          Volver
        </BotonLink>
      </div>

      {nuevoCliente && (
        <FormularioContacto
          tipoFijo="cliente"
          alTerminar={(c) => {
            setNuevoCliente(false);
            if (c) poner("cliente_id", String(c.id));
          }}
        />
      )}

      <form className={`${estilos.tarjeta} ${propio.formulario}`} onSubmit={enviar} noValidate>
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Nombre del proyecto"
            value={b.nombre}
            onChange={alEscribir("nombre")}
            error={errores.nombre}
            maxLength={120}
            placeholder="Por ejemplo: Vivienda familia Pérez"
          />
          <div className={estilos.acciones} style={{ alignItems: "end" }}>
            <CampoSelect
              etiqueta="Cliente"
              value={b.cliente_id}
              onChange={alEscribir("cliente_id")}
              error={errores.cliente_id}
              disabled={contactos.isPending}
            >
              <option value="">Elegí un cliente</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </CampoSelect>
            <Boton variante="secundario" onClick={() => setNuevoCliente(true)} disabled={nuevoCliente}>
              Nuevo cliente
            </Boton>
          </div>
        </div>

        <div className={propio.fila}>
          <CampoSelect
            etiqueta="Dónde"
            value={b.donde}
            onChange={(e) => poner("donde", e.target.value as Borrador["donde"])}
          >
            <option value="direccion">En una dirección</option>
            <option value="lote">En un lote de un loteo del estudio</option>
          </CampoSelect>
          {b.donde === "lote" ? (
            <>
              <CampoSelect
                etiqueta="Loteo"
                value={b.propiedad_id}
                onChange={(e) => {
                  poner("propiedad_id", e.target.value);
                  poner("lote_id", "");
                }}
                error={errores.ubicacion && !b.propiedad_id ? errores.ubicacion : undefined}
              >
                <option value="">Elegí un loteo</option>
                {loteos.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.titulo}
                  </option>
                ))}
              </CampoSelect>
              {b.propiedad_id && (
                <SelectorLote
                  propiedadId={Number(b.propiedad_id)}
                  valor={b.lote_id}
                  alCambiar={(v) => poner("lote_id", v)}
                  error={errores.ubicacion}
                />
              )}
            </>
          ) : (
            <>
              <CampoTexto
                etiqueta="Dirección"
                value={b.direccion}
                onChange={alEscribir("direccion")}
                error={errores.ubicacion && !b.direccion.trim() ? errores.ubicacion : undefined}
                maxLength={160}
              />
              <CampoTexto
                etiqueta="Localidad"
                value={b.localidad}
                onChange={alEscribir("localidad")}
                maxLength={80}
              />
            </>
          )}
        </div>

        <div className={propio.fila}>
          <CampoSelect etiqueta="Tipo de obra" value={b.tipo_obra} onChange={alEscribir("tipo_obra")}>
            {TIPOS_OBRA.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_OBRA[t]}
              </option>
            ))}
          </CampoSelect>
          <CampoTexto
            etiqueta="Superficie (m²)"
            inputMode="decimal"
            value={b.superficie}
            onChange={alEscribir("superficie")}
            error={errores.superficie_m2}
          />
          <CampoSelect etiqueta="Estado" value={b.estado} onChange={alEscribir("estado")}>
            {ESTADOS_PROYECTO.map((e) => (
              <option key={e} value={e}>
                {ETIQUETA_ESTADO_PROYECTO[e]}
              </option>
            ))}
          </CampoSelect>
        </div>

        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Honorario total"
            inputMode="decimal"
            value={b.honorario}
            onChange={alEscribir("honorario")}
            error={errores.honorario_total}
            ayuda="Opcional. Es la base de las etapas que cobran un porcentaje."
          />
          <CampoSelect etiqueta="Moneda" value={b.moneda} onChange={alEscribir("moneda")}>
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m === "USD" ? "Dólares (US$)" : "Pesos ($)"}
              </option>
            ))}
          </CampoSelect>
        </div>

        <CampoAreaTexto
          etiqueta="Notas"
          value={b.notas}
          onChange={alEscribir("notas")}
          rows={3}
          maxLength={2000}
        />

        <div className={estilos.acciones}>
          <Boton type="submit" disabled={guardar.isPending}>
            {guardar.isPending ? "Guardando…" : proyecto ? "Guardar cambios" : "Crear proyecto"}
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

/** Los lotes salen del plano público del loteo (el mismo que dibuja el mapa). */
function SelectorLote({
  propiedadId,
  valor,
  alCambiar,
  error,
}: {
  propiedadId: number;
  valor: string;
  alCambiar: (v: string) => void;
  error?: string;
}) {
  const { data, isPending, isError } = useLoteo(propiedadId);
  return (
    <CampoSelect
      etiqueta="Lote"
      value={valor}
      onChange={(e) => alCambiar(e.target.value)}
      disabled={isPending || isError}
      error={isError ? "Ese loteo todavía no tiene plano cargado." : error && !valor ? error : undefined}
    >
      <option value="">{isPending ? "Cargando lotes…" : "Elegí un lote"}</option>
      {data?.features.map(({ properties: l }) => (
        <option key={l.id} value={l.id}>
          Manzana {l.manzana}, lote {l.lote} ({l.id})
        </option>
      ))}
    </CampoSelect>
  );
}
