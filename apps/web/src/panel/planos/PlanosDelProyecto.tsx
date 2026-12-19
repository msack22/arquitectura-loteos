import {
  CATEGORIAS_PLANO,
  ETIQUETA_CATEGORIA_PLANO,
  ETIQUETA_ESTADO_PLANO,
  TAMANO_MAXIMO_PLANO_MB,
  type CategoriaPlano,
} from "@asociados/shared";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoSelect, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useCrearPlano, usePlanosDelProyecto, useSubirPdfPlano } from "../../datos/planos";
import estilos from "../Panel.module.css";
import propio from "../paginas/Proyectos.module.css";

/** Los planos del proyecto con su última versión, y el alta de uno nuevo con su primer PDF. */
export function PlanosDelProyecto({ proyectoId }: { proyectoId: number }) {
  const { data, isPending, error } = usePlanosDelProyecto(proyectoId);
  const subir = useSubirPdfPlano();
  const crear = useCrearPlano(proyectoId);
  const navegar = useNavigate();
  const [nombre, setNombre] = useState("");
  const [categoria, setCategoria] = useState<CategoriaPlano>("municipal");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [mensaje, setMensaje] = useState("");

  function elegir(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setMensaje("");
    if (f && f.size > TAMANO_MAXIMO_PLANO_MB * 1024 * 1024) {
      setMensaje(`El PDF pesa más de ${TAMANO_MAXIMO_PLANO_MB} MB.`);
      return setArchivo(null);
    }
    setArchivo(f);
    if (f && !nombre.trim()) setNombre(f.name.replace(/\.pdf$/i, ""));
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!nombre.trim()) return setMensaje("Poné un nombre (por ejemplo, «Planta baja»).");
    if (!archivo) return setMensaje("Elegí el PDF del plano.");
    try {
      const subido = await subir.mutateAsync(archivo);
      const p = await crear.mutateAsync({ nombre, categoria, archivo: subido.archivo, nota: null });
      void navegar(`/panel/planos/${p.id}`);
    } catch (err) {
      setMensaje(mensajeDeError(err));
    }
  }

  const ocupado = subir.isPending || crear.isPending;
  return (
    <section className={`${estilos.tarjeta} ${propio.seccion}`} aria-labelledby="titulo-planos">
      <h2 id="titulo-planos">Planos</h2>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>Todavía no hay planos.</p>
      ) : (
        <ul className={propio.listaSimple}>
          {data.map((p) => {
            const ultima = p.versiones[0]!;
            return (
              <li key={p.id}>
                <Link to={`/panel/planos/${p.id}`} className={estilos.enlace}>
                  {p.nombre}
                </Link>
                <span className={estilos.suave}>
                  {ETIQUETA_CATEGORIA_PLANO[p.categoria]} · versión {ultima.numero}
                </span>
                <span className={propio.chip} data-estado={ultima.estado}>
                  {ETIQUETA_ESTADO_PLANO[ultima.estado]}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <form
        onSubmit={(e) => void enviar(e)}
        noValidate
        className={propio.formulario}
        aria-label="Alta de plano"
      >
        <div className={propio.fila}>
          <CampoTexto
            etiqueta="Nuevo plano (PDF)"
            type="file"
            accept="application/pdf"
            onChange={elegir}
            ayuda={`Hasta ${TAMANO_MAXIMO_PLANO_MB} MB. Es privado: solo lo ve el estudio.`}
          />
          <CampoTexto
            etiqueta="Nombre"
            placeholder="Planta baja, estructura…"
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
          <Boton type="submit" variante="secundario" disabled={ocupado}>
            {subir.isPending ? "Subiendo…" : crear.isPending ? "Guardando…" : "Agregar plano"}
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
