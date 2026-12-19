import {
  MAXIMO_FOTOS_VISITA,
  urlArchivoObra,
  type DatosVisita,
  type FotoVisita,
  type UbicacionVisita,
  type Visita as TipoVisita,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoTexto, Casilla } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useProyecto } from "../../datos/proyectos";
import {
  useBorrarVisita,
  useGuardarVisita,
  useRegistrarVisita,
  useSubirFotoVisita,
  useVisita,
} from "../../datos/seguimiento";
import { hoyEnArgentina } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import propio from "../seguimiento/Seguimiento.module.css";

/**
 * Cargar o corregir una visita de obra. Pensada para usarla parada en la obra con el celular: fotos con la cámara,
 * la ubicación del teléfono y botones grandes.
 */
export function Visita() {
  const params = useParams();
  const visitaId = params.visita ? Number(params.visita) : null;
  const visita = useVisita(visitaId);
  const proyectoId = visitaId ? (visita.data?.proyecto_id ?? null) : Number(params.id);

  if (visitaId && visita.isPending) return <p role="status">Cargando…</p>;
  if (visitaId && !visita.data) {
    return (
      <p>
        {mensajeDeError(visita.error)} <Link to="/panel/proyectos">Volver a proyectos</Link>
      </p>
    );
  }
  if (!proyectoId) return null;
  return (
    <FormularioVisita key={visita.data?.revision ?? 0} proyectoId={proyectoId} visita={visita.data ?? null} />
  );
}

function FormularioVisita({ proyectoId, visita }: { proyectoId: number; visita: TipoVisita | null }) {
  const proyecto = useProyecto(proyectoId).data;
  const navegar = useNavigate();
  const registrar = useRegistrarVisita(proyectoId);
  const guardar = useGuardarVisita(proyectoId, visita?.id ?? 0);
  const borrar = useBorrarVisita(proyectoId);
  const subir = useSubirFotoVisita();

  const [fecha, setFecha] = useState(visita?.fecha ?? hoyEnArgentina());
  const [observaciones, setObservaciones] = useState(visita?.observaciones ?? "");
  const [fotos, setFotos] = useState<FotoVisita[]>(visita?.fotos ?? []);
  const [ubicacion, setUbicacion] = useState<UbicacionVisita | null>(visita?.ubicacion ?? null);
  const [visible, setVisible] = useState(visita?.visible_cliente ?? true);
  const [subiendo, setSubiendo] = useState(0);
  const [buscandoUbicacion, setBuscandoUbicacion] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const volver = `/panel/proyectos/${proyectoId}`;

  async function agregarFotos(e: ChangeEvent<HTMLInputElement>) {
    const elegidas = [...(e.target.files ?? [])];
    e.target.value = ""; // permite volver a elegir la misma foto
    setMensaje("");
    const lugar = MAXIMO_FOTOS_VISITA - fotos.length;
    if (elegidas.length > lugar)
      setMensaje(`Se pueden cargar hasta ${MAXIMO_FOTOS_VISITA} fotos por visita.`);
    for (const archivo of elegidas.slice(0, Math.max(0, lugar))) {
      setSubiendo((n) => n + 1);
      try {
        const { archivo: nombre } = await subir.mutateAsync(archivo);
        setFotos((actual) => [...actual, { archivo: nombre, nota: null }]);
      } catch (err) {
        setMensaje(mensajeDeError(err));
      } finally {
        setSubiendo((n) => n - 1);
      }
    }
  }

  function usarUbicacion() {
    if (!("geolocation" in navigator)) return setMensaje("Este navegador no da la ubicación.");
    setBuscandoUbicacion(true);
    setMensaje("");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBuscandoUbicacion(false);
        setUbicacion({
          lat: Math.round(p.coords.latitude * 1e6) / 1e6,
          lon: Math.round(p.coords.longitude * 1e6) / 1e6,
          precision_m: Math.round(p.coords.accuracy),
        });
      },
      () => {
        setBuscandoUbicacion(false);
        setMensaje("No pudimos tomar la ubicación. Revisá el permiso del navegador.");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  async function enviarFormulario(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!observaciones.trim()) return setMensaje("Escribí qué se vio en la visita.");
    if (subiendo > 0) return setMensaje("Esperá a que terminen de subir las fotos.");
    const datos: DatosVisita = { fecha, observaciones, ubicacion, fotos, visible_cliente: visible };
    try {
      if (visita) await guardar.mutateAsync({ revision: visita.revision, visita: datos });
      else await registrar.mutateAsync(datos);
      void navegar(volver);
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  async function borrarVisita() {
    if (!visita || !window.confirm("¿Borrar esta visita? No se puede deshacer.")) return;
    try {
      await borrar.mutateAsync(visita.id);
      void navegar(volver);
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  const guardando = registrar.isPending || guardar.isPending;
  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>{visita ? "Visita de obra" : "Nueva visita de obra"}</h1>
          {proyecto && <p>{proyecto.nombre}</p>}
        </div>
      </div>

      <form onSubmit={(e) => void enviarFormulario(e)} noValidate className={propio.visita}>
        <CampoTexto
          etiqueta="Fecha"
          type="date"
          value={fecha}
          max={hoyEnArgentina()}
          onChange={(e) => setFecha(e.target.value)}
          required
        />
        <CampoAreaTexto
          etiqueta="Observaciones"
          value={observaciones}
          rows={6}
          maxLength={4000}
          placeholder="Qué se hizo, qué falta, qué hay que corregir…"
          onChange={(e) => setObservaciones(e.target.value)}
          required
        />

        <fieldset className={propio.bloque}>
          <legend>Fotos</legend>
          {fotos.length > 0 && (
            <ul className={propio.fotos} aria-label="Fotos de la visita">
              {fotos.map((f, i) => (
                <li key={f.archivo}>
                  <img src={urlArchivoObra(f.archivo)} alt={f.nota ?? `Foto ${i + 1}`} loading="lazy" />
                  <input
                    type="text"
                    aria-label={`Nota de la foto ${i + 1}`}
                    placeholder="Nota (opcional)"
                    maxLength={200}
                    value={f.nota ?? ""}
                    onChange={(e) =>
                      setFotos((actual) =>
                        actual.map((x) =>
                          x.archivo === f.archivo ? { ...x, nota: e.target.value || null } : x,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className={propio.quitar}
                    onClick={() => setFotos((actual) => actual.filter((x) => x.archivo !== f.archivo))}
                    aria-label={`Quitar la foto ${i + 1}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className={propio.botonArchivo}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              onChange={(e) => void agregarFotos(e)}
              disabled={fotos.length >= MAXIMO_FOTOS_VISITA}
            />
            {subiendo > 0
              ? `Subiendo ${subiendo} ${subiendo === 1 ? "foto" : "fotos"}…`
              : "Sacar o elegir fotos"}
          </label>
          <p className={estilos.suave}>Se achican antes de subir y se les borran los datos de ubicación.</p>
        </fieldset>

        <fieldset className={propio.bloque}>
          <legend>Ubicación</legend>
          {ubicacion ? (
            <p>
              Tomada con una precisión de {ubicacion.precision_m} m.{" "}
              <a
                href={`https://www.google.com/maps?q=${ubicacion.lat},${ubicacion.lon}`}
                target="_blank"
                rel="noopener noreferrer"
                className={estilos.enlace}
              >
                Ver en el mapa
              </a>{" "}
              <button type="button" className={propio.enlaceBoton} onClick={() => setUbicacion(null)}>
                Quitar
              </button>
            </p>
          ) : (
            <Boton type="button" variante="secundario" onClick={usarUbicacion} disabled={buscandoUbicacion}>
              {buscandoUbicacion ? "Buscando ubicación…" : "Usar mi ubicación"}
            </Boton>
          )}
        </fieldset>

        <Casilla
          etiqueta="Mostrar en el portal del cliente"
          checked={visible}
          onChange={(e) => setVisible(e.target.checked)}
        />

        {mensaje && (
          <p className={estilos.error} role="alert">
            {mensaje}
          </p>
        )}
        <div className={propio.botonesVisita}>
          <Boton type="submit" disabled={guardando || subiendo > 0}>
            {guardando ? "Guardando…" : visita ? "Guardar cambios" : "Guardar visita"}
          </Boton>
          <BotonLink to={volver} variante="secundario">
            Cancelar
          </BotonLink>
          {visita && (
            <Boton
              type="button"
              variante="fantasma"
              onClick={() => void borrarVisita()}
              disabled={borrar.isPending}
            >
              Borrar visita
            </Boton>
          )}
        </div>
        {visita && <p className={estilos.suave}>Cargada por {visita.cargada_por}.</p>}
      </form>
    </>
  );
}
