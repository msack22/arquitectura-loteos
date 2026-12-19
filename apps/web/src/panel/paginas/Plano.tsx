import {
  CATEGORIAS_PLANO,
  ETIQUETA_CATEGORIA_PLANO,
  ETIQUETA_ESTADO_PLANO,
  TAMANO_MAXIMO_PLANO_MB,
  urlArchivoObra,
  type CategoriaPlano,
  type EstadoVersionPlano,
  type Plano as PlanoDetalle,
  type VersionPlano,
} from "@asociados/shared";
import { lazy, Suspense, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { Tabla } from "../../componentes/Tabla";
import { mensajeDeError } from "../../datos/api";
import {
  useCambiarEstadoPlano,
  useEditarPlano,
  usePlano,
  useSubirPdfPlano,
  useSubirVersionPlano,
} from "../../datos/planos";
import { diaDeInstante, fechaCorta, hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

// pdf.js es pesado: se baja recién al abrir un plano.
const VisorPdf = lazy(() => import("../../componentes/VisorPdf").then((m) => ({ default: m.VisorPdf })));

/** Siguiente paso de cada estado (el botón principal) y el paso atrás para corregir un error. */
const AVANZAR: Partial<Record<EstadoVersionPlano, EstadoVersionPlano>> = {
  borrador: "visado",
  visado: "conforme_a_obra",
};
const RETROCEDER: Partial<Record<EstadoVersionPlano, EstadoVersionPlano>> = {
  visado: "borrador",
  conforme_a_obra: "visado",
};

/** Un plano: el visor de la versión elegida, el historial de versiones y la carga de una nueva. */
export function Plano() {
  const id = Number(useParams().id);
  const [busqueda, setBusqueda] = useSearchParams();
  const { data: p, isPending, error } = usePlano(id);

  if (isPending) return <p role="status">Cargando…</p>;
  if (!p) {
    return (
      <p>
        {mensajeDeError(error)} <Link to="/panel/proyectos">Volver a proyectos</Link>
      </p>
    );
  }
  const pedida = Number(busqueda.get("version"));
  const vista = p.versiones.find((v) => v.numero === pedida) ?? p.versiones[0]!;
  const verVersion = (n: number) => setBusqueda(n === p.versiones[0]!.numero ? {} : { version: String(n) });

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>
            {p.nombre}{" "}
            <span className={propio.chip} data-estado={vista.estado}>
              {ETIQUETA_ESTADO_PLANO[vista.estado]}
            </span>
          </h1>
          <p>
            {ETIQUETA_CATEGORIA_PLANO[p.categoria]} ·{" "}
            <Link to={`/panel/proyectos/${p.proyecto.id}`} className={estilos.enlace}>
              {p.proyecto.nombre}
            </Link>{" "}
            · viendo la versión {vista.numero}
            {vista.numero !== p.versiones[0]!.numero && " (hay una más nueva)"}
          </p>
        </div>
      </div>
      <Suspense fallback={<p role="status">Abriendo el visor…</p>}>
        <VisorPdf
          key={vista.archivo}
          url={urlArchivoObra(vista.archivo)}
          titulo={`${p.nombre}, versión ${vista.numero}`}
          nombreDescarga={`${p.nombre} - v${vista.numero}.pdf`}
        />
      </Suspense>
      <div className={propio.grilla}>
        <Versiones key={p.revision} plano={p} vista={vista.numero} alVer={verVersion} />
        <div className={propio.columna}>
          <NuevaVersion key={p.revision} plano={p} alSubir={() => setBusqueda({})} />
          <Datos key={`datos-${p.revision}`} plano={p} />
        </div>
      </div>
    </>
  );
}

function Versiones({
  plano: p,
  vista,
  alVer,
}: {
  plano: PlanoDetalle;
  vista: number;
  alVer: (n: number) => void;
}) {
  const cambiar = useCambiarEstadoPlano(p.proyecto.id, p.id);
  const [fecha, setFecha] = useState(hoyEnArgentina());
  const [mensaje, setMensaje] = useState("");
  const ultima = p.versiones[0]!.numero;

  function pasar(v: VersionPlano, estado: EstadoVersionPlano) {
    setMensaje("");
    cambiar.mutate(
      { revision: p.revision, numero: v.numero, estado, fecha },
      { onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-versiones">
      <h2 id="titulo-versiones">Versiones</h2>
      <p className={estilos.suave}>
        Cada PDF queda guardado: nada se reemplaza. Para visar o marcar conforme a obra se usa esta fecha (la
        del sello):
      </p>
      <div className={propio.filaAgregar}>
        <CampoTexto
          etiqueta="Fecha del cambio"
          type="date"
          value={fecha}
          max={hoyEnArgentina()}
          onChange={(e) => setFecha(e.target.value)}
        />
      </div>
      <Tabla titulo="Versiones del plano">
        <thead>
          <tr>
            <th>Versión</th>
            <th>Estado</th>
            <th>Subida</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {p.versiones.map((v) => {
            const avanzar = AVANZAR[v.estado];
            const retroceder = RETROCEDER[v.estado];
            const puedeAvanzar = avanzar && (avanzar !== "conforme_a_obra" || v.numero === ultima);
            return (
              <tr key={v.numero} aria-current={v.numero === vista ? "true" : undefined}>
                <td>
                  <strong>v{v.numero}</strong>
                  {v.nota && (
                    <>
                      <br />
                      <span className={estilos.suave}>{v.nota}</span>
                    </>
                  )}
                </td>
                <td>
                  <span className={propio.chip} data-estado={v.estado}>
                    {ETIQUETA_ESTADO_PLANO[v.estado]}
                  </span>
                  {v.estado_el && (
                    <>
                      <br />
                      <span className={estilos.suave}>
                        {fechaCorta(v.estado_el)} · {v.estado_por}
                      </span>
                    </>
                  )}
                </td>
                <td>
                  {fechaCorta(diaDeInstante(v.subida_el))}
                  <br />
                  <span className={estilos.suave}>{v.subida_por}</span>
                </td>
                <td>
                  <div className={propio.accionesFila}>
                    {v.numero !== vista && (
                      <Boton variante="secundario" tamano="chico" onClick={() => alVer(v.numero)}>
                        Ver
                      </Boton>
                    )}
                    {puedeAvanzar && (
                      <Boton tamano="chico" onClick={() => pasar(v, avanzar)} disabled={cambiar.isPending}>
                        {avanzar === "visado" ? "Marcar visado" : "Conforme a obra"}
                      </Boton>
                    )}
                    {retroceder && (
                      <Boton
                        variante="fantasma"
                        tamano="chico"
                        onClick={() => pasar(v, retroceder)}
                        disabled={cambiar.isPending}
                        aria-label={`Volver la versión ${v.numero} a ${ETIQUETA_ESTADO_PLANO[retroceder].toLowerCase()}`}
                      >
                        Deshacer
                      </Boton>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </section>
  );
}

function NuevaVersion({ plano: p, alSubir }: { plano: PlanoDetalle; alSubir: () => void }) {
  const subir = useSubirPdfPlano();
  const agregar = useSubirVersionPlano(p.proyecto.id, p.id);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [nota, setNota] = useState("");
  const [mensaje, setMensaje] = useState("");

  function elegir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setMensaje(
      f && f.size > TAMANO_MAXIMO_PLANO_MB * 1024 * 1024 ? `Pesa más de ${TAMANO_MAXIMO_PLANO_MB} MB.` : "",
    );
    setArchivo(f && f.size <= TAMANO_MAXIMO_PLANO_MB * 1024 * 1024 ? f : null);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!archivo) return setMensaje("Elegí el PDF de la versión nueva.");
    try {
      const subido = await subir.mutateAsync(archivo);
      await agregar.mutateAsync({ revision: p.revision, archivo: subido.archivo, nota: nota || null });
      alSubir();
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  return (
    <form
      onSubmit={(e) => void enviar(e)}
      noValidate
      className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
      aria-label="Versión nueva"
    >
      <h2>Versión nueva</h2>
      <CampoTexto
        etiqueta={`PDF de la versión ${p.versiones[0]!.numero + 1}`}
        type="file"
        accept="application/pdf"
        onChange={elegir}
        ayuda={`Hasta ${TAMANO_MAXIMO_PLANO_MB} MB. Arranca en borrador.`}
      />
      <CampoTexto
        etiqueta="Qué cambia (opcional)"
        value={nota}
        maxLength={300}
        onChange={(e) => setNota(e.target.value)}
      />
      <div className={estilos.acciones}>
        <Boton type="submit" disabled={subir.isPending || agregar.isPending}>
          {subir.isPending ? "Subiendo…" : "Subir versión"}
        </Boton>
      </div>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </form>
  );
}

function Datos({ plano: p }: { plano: PlanoDetalle }) {
  const editar = useEditarPlano(p.proyecto.id, p.id);
  const [nombre, setNombre] = useState(p.nombre);
  const [categoria, setCategoria] = useState<CategoriaPlano>(p.categoria);
  const [mensaje, setMensaje] = useState("");
  const sinCambios = nombre.trim() === p.nombre && categoria === p.categoria;

  function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!nombre.trim()) return setMensaje("Poné un nombre.");
    editar.mutate(
      { revision: p.revision, nombre, categoria },
      { onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
      aria-label="Datos del plano"
    >
      <h2>Datos del plano</h2>
      <div className={propio.fila}>
        <CampoTexto
          etiqueta="Nombre"
          value={nombre}
          maxLength={120}
          onChange={(e) => setNombre(e.target.value)}
        />
        <CampoSelect
          etiqueta="Tipo"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value as CategoriaPlano)}
        >
          {CATEGORIAS_PLANO.map((c) => (
            <option key={c} value={c}>
              {ETIQUETA_CATEGORIA_PLANO[c]}
            </option>
          ))}
        </CampoSelect>
      </div>
      <div className={estilos.acciones}>
        <Boton type="submit" variante="secundario" disabled={editar.isPending || sinCambios}>
          Guardar
        </Boton>
      </div>
      {mensaje && (
        <p className={estilos.error} role="alert">
          {mensaje}
        </p>
      )}
    </form>
  );
}
