import {
  ETIQUETA_ESTADO_VERSION,
  ETIQUETA_PLANTILLA,
  MONEDAS,
  PLANTILLAS_PRESUPUESTO,
  textoDinero,
  type Moneda,
  type PlantillaPresupuesto,
} from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useCrearPresupuesto, usePresupuestosDelProyecto } from "../../datos/presupuestos";
import estilos from "../Panel.module.css";
import propio from "../paginas/Proyectos.module.css";

/** Los presupuestos de un proyecto, con su última versión, y el alta de uno nuevo. */
export function PresupuestosDelProyecto({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = usePresupuestosDelProyecto(proyectoId);
  const crear = useCrearPresupuesto(proyectoId);
  const navegar = useNavigate();
  const [titulo, setTitulo] = useState("");
  const [moneda, setMoneda] = useState<Moneda>("ARS");
  const [plantilla, setPlantilla] = useState<PlantillaPresupuesto>("vivienda");
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setMensaje("Poné un título (por ejemplo, «Obra completa»).");
      return;
    }
    setMensaje("");
    crear.mutate(
      { titulo, moneda, plantilla },
      {
        onSuccess: (p) => void navegar(`/panel/presupuestos/${p.id}`),
        onError: (err) => setMensaje(mensajeDeError(err)),
      },
    );
  }

  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-presupuestos">
      <h2 id="titulo-presupuestos">Presupuestos</h2>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay presupuestos.</p>
      ) : (
        <ul className={propio.listaSimple}>
          {data.map((p) => {
            const ultima = p.versiones[0]!;
            const aprobada = p.versiones.find((v) => v.estado === "aprobado");
            return (
              <li key={p.id}>
                <Link to={`/panel/presupuestos/${p.id}`} className={estilos.enlace}>
                  {p.titulo}
                </Link>
                <span className={estilos.suave}>
                  Versión {ultima.numero} · {textoDinero({ monto: ultima.total, moneda: ultima.moneda })}
                </span>
                <span className={propio.chip} data-estado={ultima.estado}>
                  {ETIQUETA_ESTADO_VERSION[ultima.estado]}
                </span>
                {aprobada && aprobada !== ultima && (
                  <span className={estilos.suave}>Aprobada: versión {aprobada.numero}</span>
                )}
                {aprobada && (
                  <Link to={`/panel/presupuestos/${p.id}/obra`} className={estilos.enlace}>
                    Gastos y certificados
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form onSubmit={enviar} noValidate className={propio.formulario} aria-label="Alta de presupuesto">
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Nuevo presupuesto"
            placeholder="Obra completa, pileta, quincho…"
            value={titulo}
            maxLength={120}
            onChange={(e) => setTitulo(e.target.value)}
            error={mensaje || undefined}
          />
          <CampoSelect etiqueta="Moneda" value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}>
            {MONEDAS.map((m) => (
              <option key={m} value={m}>
                {m === "ARS" ? "Pesos" : "Dólares"}
              </option>
            ))}
          </CampoSelect>
          <CampoSelect
            etiqueta="Empezar con"
            value={plantilla}
            onChange={(e) => setPlantilla(e.target.value as PlantillaPresupuesto)}
          >
            {PLANTILLAS_PRESUPUESTO.map((p) => (
              <option key={p} value={p}>
                {ETIQUETA_PLANTILLA[p]}
              </option>
            ))}
          </CampoSelect>
        </div>
        <div className={estilos.acciones}>
          <Boton type="submit" variante="secundario" disabled={crear.isPending}>
            {crear.isPending ? "Creando…" : "Crear presupuesto"}
          </Boton>
        </div>
      </form>
    </section>
  );
}
