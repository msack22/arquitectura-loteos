import {
  ETIQUETA_OPERACION,
  linkWhatsApp,
  MAXIMO_CARACTERES_MENSAJE,
  SUGERENCIAS_ASISTENTE,
  type EventoChat,
  type TarjetaPropiedad,
} from "@asociados/shared";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { avisarLotes, conversar } from "../datos/asistente";
import { useConfiguracion } from "../datos/configuracion";
import { registrarConsulta } from "../datos/registroConsultas";
import { precioTexto } from "../modulos/propiedades/presentacion";
import { Foto } from "./Foto";
import estilos from "./Asistente.module.css";

interface Mensaje {
  id: number;
  rol: "persona" | "asistente";
  texto: string;
  propiedades: TarjetaPropiedad[];
  whatsapp: string | null;
  error: boolean;
}

/** Por si el modelo igual escribe Markdown: se sacan asteriscos y numerales (el texto se muestra tal cual, sin HTML). */
export const sinMarkdown = (texto: string) =>
  texto
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*\*\s+/gm, "- ");

const SIN_RESPUESTA = "No pudimos responder ahora. Probá de nuevo en un rato o escribinos por WhatsApp.";

/**
 * Asistente de búsqueda del sitio público: botón flotante y panel de chat. El texto del asistente se muestra
 * como texto plano (nunca HTML); las tarjetas solo llevan datos publicados que manda la API.
 */
export function Asistente() {
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [borrador, setBorrador] = useState("");
  const [enviando, setEnviando] = useState(false);
  const conversacion = useRef<string | null>(null);
  const control = useRef<AbortController | null>(null);
  const siguienteId = useRef(1);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const lista = useRef<HTMLOListElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idTitulo = useId();
  const idNota = useId();

  useEffect(() => () => control.current?.abort(), []);
  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);
  useEffect(() => {
    const ultimo = lista.current?.lastElementChild;
    ultimo?.scrollIntoView?.({ block: "end" });
  }, [mensajes]);

  function cerrar() {
    setAbierto(false);
    boton.current?.focus();
  }

  function actualizarUltimo(cambio: (m: Mensaje) => Mensaje) {
    setMensajes((ms) => {
      const ultimo = ms.at(-1);
      return ultimo ? [...ms.slice(0, -1), cambio(ultimo)] : ms;
    });
  }

  function alEvento(e: EventoChat) {
    switch (e.tipo) {
      case "texto":
        actualizarUltimo((m) => ({ ...m, texto: m.texto + e.texto }));
        break;
      case "propiedades":
        actualizarUltimo((m) => ({ ...m, propiedades: e.propiedades }));
        break;
      case "lotes":
        avisarLotes(e.lotes);
        break;
      case "whatsapp":
        actualizarUltimo((m) => ({ ...m, whatsapp: e.mensaje }));
        break;
      case "fin":
        conversacion.current = e.conversacion;
        break;
      case "error":
        actualizarUltimo((m) => ({ ...m, texto: m.texto || e.mensaje, error: true }));
        break;
    }
  }

  async function enviar(texto: string) {
    const mensaje = texto.trim().slice(0, MAXIMO_CARACTERES_MENSAJE);
    if (!mensaje || enviando) return;
    const nuevo = (rol: Mensaje["rol"], t: string): Mensaje => ({
      id: siguienteId.current++,
      rol,
      texto: t,
      propiedades: [],
      whatsapp: null,
      error: false,
    });
    setMensajes((ms) => [...ms, nuevo("persona", mensaje), nuevo("asistente", "")]);
    setBorrador("");
    setEnviando(true);
    control.current = new AbortController();
    try {
      await conversar({ conversacion: conversacion.current, mensaje }, alEvento, control.current.signal);
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        actualizarUltimo((m) => ({ ...m, texto: m.texto || SIN_RESPUESTA, error: !m.texto }));
      }
    } finally {
      setEnviando(false);
      entrada.current?.focus();
    }
  }

  function alEnviar(e: FormEvent) {
    e.preventDefault();
    void enviar(borrador);
  }

  return (
    <div className={estilos.asistente} data-abierto={abierto || undefined}>
      {abierto && (
        <section
          className={estilos.panel}
          role="dialog"
          aria-labelledby={idTitulo}
          aria-describedby={idNota}
          onKeyDown={(e) => {
            if (e.key === "Escape") cerrar();
          }}
        >
          <header className={estilos.cabecera}>
            <h2 id={idTitulo} className={estilos.titulo}>
              Asistente de búsqueda
            </h2>
            <button
              type="button"
              className={estilos.cerrar}
              onClick={cerrar}
              aria-label="Cerrar el asistente"
            >
              ×
            </button>
          </header>

          <div className={estilos.cuerpo}>
            {mensajes.length === 0 ? (
              <div className={estilos.inicio}>
                <p>Contame qué buscás y te muestro lo que tenemos publicado.</p>
                <ul className={estilos.sugerencias}>
                  {SUGERENCIAS_ASISTENTE.map((s) => (
                    <li key={s}>
                      <button type="button" className={estilos.sugerencia} onClick={() => void enviar(s)}>
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ol ref={lista} className={estilos.mensajes} aria-live="polite" aria-busy={enviando}>
                {mensajes.map((m) => (
                  <li key={m.id} className={m.rol === "persona" ? estilos.persona : estilos.respuesta}>
                    <span className="solo-lectores">{m.rol === "persona" ? "Vos:" : "Asistente:"}</span>
                    {m.texto ? (
                      <p className={`${estilos.burbuja} ${m.error ? estilos.error : ""}`}>
                        {m.rol === "asistente" ? sinMarkdown(m.texto) : m.texto}
                      </p>
                    ) : (
                      <p className={`${estilos.burbuja} ${estilos.escribiendo}`}>Buscando…</p>
                    )}
                    {m.propiedades.length > 0 && (
                      <ul className={estilos.tarjetas} aria-label="Propiedades sugeridas">
                        {m.propiedades.map((p) => (
                          <li key={p.id}>
                            <Tarjeta propiedad={p} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {m.whatsapp && <SeguirPorWhatsApp mensaje={m.whatsapp} />}
                  </li>
                ))}
              </ol>
            )}
          </div>

          <form className={estilos.formulario} onSubmit={alEnviar}>
            <label className="solo-lectores" htmlFor={`${idTitulo}-entrada`}>
              Tu mensaje
            </label>
            <textarea
              id={`${idTitulo}-entrada`}
              ref={entrada}
              className={estilos.entrada}
              rows={2}
              value={borrador}
              maxLength={MAXIMO_CARACTERES_MENSAJE}
              placeholder="Ej.: terreno de hasta USD 40.000"
              onChange={(e) => setBorrador(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void enviar(borrador);
                }
              }}
            />
            <button type="submit" className={estilos.enviar} disabled={enviando || !borrador.trim()}>
              Enviar
            </button>
          </form>
          <p id={idNota} className={estilos.nota}>
            Respuestas automáticas con lo publicado en el sitio: confirmá siempre con el estudio. No escribas
            datos personales.
          </p>
        </section>
      )}

      <button
        ref={boton}
        type="button"
        className={estilos.abrir}
        aria-expanded={abierto}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
      >
        {abierto ? "Cerrar" : "¿Qué estás buscando?"}
      </button>
    </div>
  );
}

function Tarjeta({ propiedad: p }: { propiedad: TarjetaPropiedad }) {
  return (
    <article className={estilos.tarjeta}>
      {p.foto ? <Foto src={p.foto} alt="" className={estilos.foto} /> : <div className={estilos.foto} />}
      <div>
        <h3 className={estilos.nombre}>{p.titulo}</h3>
        <p className={estilos.dato}>
          {ETIQUETA_OPERACION[p.operacion]} · {p.ubicacion}
        </p>
        <p className={estilos.precio}>{precioTexto(p)}</p>
        <Link to={p.url} className={estilos.ficha}>
          Ver ficha
        </Link>
      </div>
    </article>
  );
}

function SeguirPorWhatsApp({ mensaje }: { mensaje: string }) {
  const config = useConfiguracion();
  const enlace = linkWhatsApp(config?.whatsapp ?? "", mensaje);
  if (!enlace) return null;
  return (
    <a
      className={estilos.whatsapp}
      href={enlace}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrarConsulta({ origen: "general" })}
    >
      Seguir por WhatsApp
    </a>
  );
}
