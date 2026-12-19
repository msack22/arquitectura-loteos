import { rutaPortal } from "@asociados/shared";
import { useState } from "react";
import { Boton } from "../../componentes/Boton";
import { mensajeDeError } from "../../datos/api";
import { useAccesoPortal, useGenerarAccesoPortal, useRevocarAccesoPortal } from "../../datos/portal";
import { diaDeInstante, fechaCorta } from "../proyectos/presentacion";
import estilos from "../Panel.module.css";
import comun from "../paginas/Proyectos.module.css";
import propio from "./Portal.module.css";

/**
 * El enlace privado del cliente: lo ve sin usuario ni contraseña, solo lectura. El token se muestra una única
 * vez, al generarlo; si se pierde, se genera otro (y el anterior deja de andar).
 */
export function PortalDelProyecto({ proyectoId }: { proyectoId: number }) {
  const acceso = useAccesoPortal(proyectoId);
  const generar = useGenerarAccesoPortal(proyectoId);
  const revocar = useRevocarAccesoPortal(proyectoId);
  const [enlace, setEnlace] = useState("");
  const [mensaje, setMensaje] = useState("");
  const activo = acceso.data?.activo ?? false;

  async function nuevoEnlace() {
    if (
      activo &&
      !window.confirm("Se genera un enlace nuevo y el que tiene el cliente deja de andar. ¿Seguir?")
    )
      return;
    setMensaje("");
    try {
      const { token } = await generar.mutateAsync();
      setEnlace(`${window.location.origin}${rutaPortal(token)}`);
    } catch (e) {
      setMensaje(mensajeDeError(e));
    }
  }

  async function desactivar() {
    if (!window.confirm("El cliente ya no va a poder entrar con su enlace. ¿Desactivarlo?")) return;
    setMensaje("");
    try {
      await revocar.mutateAsync();
      setEnlace("");
    } catch (e) {
      setMensaje(mensajeDeError(e));
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlace);
      setMensaje("Enlace copiado.");
    } catch {
      setMensaje("No se pudo copiar: seleccioná el enlace y copialo a mano.");
    }
  }

  return (
    <section className={`${estilos.tarjeta} ${comun.seccion}`} aria-labelledby="titulo-portal">
      <h2 id="titulo-portal">Portal del cliente</h2>
      <p className={estilos.suave}>
        Un enlace privado para que el cliente vea el avance, las fotos de las visitas marcadas para él y sus
        pagos. No ve notas internas ni lo que es solo para el estudio.
      </p>
      {acceso.isPending ? (
        <p role="status">Cargando…</p>
      ) : acceso.error ? (
        <p className={estilos.error}>{mensajeDeError(acceso.error)}</p>
      ) : activo ? (
        <p>
          Enlace activo, generado el {fechaCorta(diaDeInstante(acceso.data.creado_el!))} por{" "}
          {acceso.data.creado_por}.
        </p>
      ) : (
        <p>Todavía no tiene enlace.</p>
      )}

      {enlace && (
        <div className={propio.enlace}>
          <label htmlFor="enlace-portal">Enlace para el cliente</label>
          <input id="enlace-portal" readOnly value={enlace} onFocus={(e) => e.target.select()} />
          <p className={estilos.suave}>
            Copialo ahora: por seguridad no se vuelve a mostrar. Si se pierde, generá otro.
          </p>
        </div>
      )}

      <div className={estilos.acciones}>
        {enlace && (
          <Boton tamano="chico" onClick={() => void copiar()}>
            Copiar enlace
          </Boton>
        )}
        <Boton
          variante="secundario"
          tamano="chico"
          onClick={() => void nuevoEnlace()}
          disabled={generar.isPending}
        >
          {activo ? "Generar enlace nuevo" : "Generar enlace"}
        </Boton>
        {activo && (
          <Boton
            variante="fantasma"
            tamano="chico"
            onClick={() => void desactivar()}
            disabled={revocar.isPending}
          >
            Desactivar
          </Boton>
        )}
      </div>
      {mensaje && (
        <p className={estilos.suave} role="status">
          {mensaje}
        </p>
      )}
    </section>
  );
}
