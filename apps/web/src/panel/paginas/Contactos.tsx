import {
  ContactoEntradaSchema,
  ETIQUETA_TIPO_CONTACTO,
  TIPOS_CONTACTO,
  normalizar,
  type Contacto,
  type TipoContacto,
} from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Boton } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Pestanas } from "../../componentes/Pestanas";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import { useContactos, useGuardarContacto } from "../../datos/proyectos";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

type Filtro = TipoContacto | "todos";
const OPCIONES = [
  { id: "todos" as const, etiqueta: "Todos" },
  ...TIPOS_CONTACTO.map((t) => ({ id: t, etiqueta: `${ETIQUETA_TIPO_CONTACTO[t]}s` })),
];

export function Contactos() {
  const { data, isPending, error } = useContactos();
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [editando, setEditando] = useState<Contacto | "nuevo" | null>(null);
  const q = normalizar(busqueda.trim());
  const lista = (data ?? []).filter(
    (c) => (filtro === "todos" || c.tipo === filtro) && (!q || normalizar(c.nombre).includes(q)),
  );

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Contactos</h1>
          <p>Clientes, contratistas y proveedores. Solo los ve quien trabaja en proyectos.</p>
        </div>
        <Boton onClick={() => setEditando("nuevo")}>Nuevo contacto</Boton>
      </div>

      {editando && (
        <FormularioContacto
          key={editando === "nuevo" ? "nuevo" : editando.id}
          contacto={editando === "nuevo" ? undefined : editando}
          alTerminar={() => setEditando(null)}
        />
      )}

      <div className={estilos.barraHerramientas}>
        <Pestanas etiqueta="Tipo de contacto" opciones={OPCIONES} valor={filtro} onCambiar={setFiltro} />
        <input
          type="search"
          className={propio.buscar}
          placeholder="Buscar por nombre"
          aria-label="Buscar contacto por nombre"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : lista.length === 0 ? (
        <p>{data?.length ? "Ningún contacto coincide." : "Todavía no hay contactos cargados."}</p>
      ) : (
        <Tabla titulo="Contactos">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Teléfono</th>
              <th>Email</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <th scope="row">
                  {c.nombre}
                  {c.notas && <div className={estilos.suave}>{c.notas}</div>}
                </th>
                <td>{ETIQUETA_TIPO_CONTACTO[c.tipo]}</td>
                <td>{c.telefono ?? "—"}</td>
                <td>{c.email ?? "—"}</td>
                <td>
                  <Boton variante="secundario" tamano="chico" onClick={() => setEditando(c)}>
                    Editar
                  </Boton>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabla>
      )}
    </>
  );
}

const CAMPOS = ["nombre", "telefono", "email", "cuit"] as const;
type Errores = Partial<Record<(typeof CAMPOS)[number], string>>;

/** Alta o edición de un contacto. También se usa desde el alta de proyecto para crear un cliente. */
export function FormularioContacto({
  contacto,
  tipoFijo,
  alTerminar,
}: {
  contacto?: Contacto;
  tipoFijo?: TipoContacto;
  alTerminar: (guardado?: Contacto) => void;
}) {
  const [tipo, setTipo] = useState<TipoContacto>(contacto?.tipo ?? tipoFijo ?? "cliente");
  const [valores, setValores] = useState({
    nombre: contacto?.nombre ?? "",
    telefono: contacto?.telefono ?? "",
    email: contacto?.email ?? "",
    cuit: contacto?.cuit ?? "",
    notas: contacto?.notas ?? "",
  });
  const [errores, setErrores] = useState<Errores>({});
  const [aviso, setAviso] = useState("");
  const guardar = useGuardarContacto(contacto?.id ?? null);

  const campo = (nombre: keyof typeof valores) => ({
    value: valores[nombre],
    onChange: (e: { target: { value: string } }) => {
      setValores((v) => ({ ...v, [nombre]: e.target.value }));
      setErrores((x) => ({ ...x, [nombre]: undefined }));
    },
  });

  function enviar(e: FormEvent) {
    e.preventDefault();
    const r = ContactoEntradaSchema.safeParse({ tipo, ...valores });
    if (!r.success) {
      const nuevos: Errores = {};
      for (const issue of r.error.issues) {
        const k = issue.path[0] as keyof Errores;
        if (CAMPOS.includes(k)) nuevos[k] ??= k === "nombre" ? "Escribí el nombre." : issue.message;
      }
      setErrores(nuevos);
      return;
    }
    guardar.mutate(r.data, {
      onSuccess: (g) => alTerminar(g),
      onError: (err) => setAviso(mensajeDeError(err)),
    });
  }

  const titulo = contacto
    ? `Editar ${contacto.nombre}`
    : tipoFijo === "cliente"
      ? "Nuevo cliente"
      : "Nuevo contacto";
  return (
    <form
      className={`${estilos.tarjeta} ${propio.formulario}`}
      onSubmit={enviar}
      noValidate
      aria-label={titulo}
    >
      <h2>{titulo}</h2>
      <div className={propio.fila}>
        <CampoTexto etiqueta="Nombre" {...campo("nombre")} error={errores.nombre} maxLength={120} />
        {!tipoFijo && (
          <CampoSelect etiqueta="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoContacto)}>
            {TIPOS_CONTACTO.map((t) => (
              <option key={t} value={t}>
                {ETIQUETA_TIPO_CONTACTO[t]}
              </option>
            ))}
          </CampoSelect>
        )}
      </div>
      <div className={propio.fila}>
        <CampoTexto etiqueta="Teléfono" type="tel" {...campo("telefono")} error={errores.telefono} />
        <CampoTexto etiqueta="Email" type="email" {...campo("email")} error={errores.email} />
        <CampoTexto etiqueta="CUIT" inputMode="numeric" {...campo("cuit")} error={errores.cuit} />
      </div>
      <CampoAreaTexto etiqueta="Notas" {...campo("notas")} maxLength={1000} rows={2} />
      <div className={estilos.acciones}>
        <Boton type="submit" disabled={guardar.isPending}>
          {guardar.isPending ? "Guardando…" : "Guardar"}
        </Boton>
        <Boton variante="secundario" onClick={() => alTerminar()}>
          Cancelar
        </Boton>
      </div>
      {aviso && (
        <p className={estilos.error} role="alert">
          {aviso}
        </p>
      )}
    </form>
  );
}
