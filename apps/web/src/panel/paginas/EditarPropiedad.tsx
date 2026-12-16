import {
  ESTADOS_PROPIEDAD,
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_OPERACION,
  ETIQUETA_SERVICIO,
  ETIQUETA_TIPO,
  MONEDAS,
  OPERACIONES,
  rutaPropiedad,
  SERVICIOS,
  TIPOS_PROPIEDAD,
  type Propiedad,
} from "@asociados/shared";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Boton, BotonLink } from "../../componentes/Boton";
import { CampoAreaTexto, CampoSelect, CampoTexto, Casilla } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import { useGuardarPropiedad, useSubirFoto } from "../../datos/panel";
import { usePropiedad } from "../../datos/propiedades";
import { aBorrador, aEntrada, type Borrador, type ErroresFormulario } from "../formularioPropiedad";
import estilos from "../Panel.module.css";
import propio from "./EditarPropiedad.module.css";

export function EditarPropiedad() {
  const { id } = useParams();
  const numero = id ? Number(id) : null;
  const { propiedad, isPending, isFetching } = usePropiedad(numero);

  if (numero !== null && (isPending || (!propiedad && isFetching))) return <p role="status">Cargando…</p>;
  if (numero !== null && !propiedad) {
    return (
      <p>
        Esa propiedad no existe. <Link to="/panel/propiedades">Volver al listado</Link>
      </p>
    );
  }
  // `key`: al pasar de una propiedad a otra, el formulario arranca de cero.
  return <Formulario key={numero ?? "nueva"} propiedad={propiedad} />;
}

function Formulario({ propiedad }: { propiedad?: Propiedad }) {
  const [b, setB] = useState<Borrador>(() => aBorrador(propiedad));
  const [errores, setErrores] = useState<ErroresFormulario>({});
  const [aviso, setAviso] = useState("");
  const guardar = useGuardarPropiedad(propiedad?.id ?? null);
  const subir = useSubirFoto();
  const navegar = useNavigate();
  const archivo = useRef<HTMLInputElement>(null);

  const poner = <K extends keyof Borrador>(campo: K, valor: Borrador[K]) =>
    setB((x) => ({ ...x, [campo]: valor }));
  const alEscribir =
    (campo: keyof Borrador) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      poner(campo, e.target.value as never);

  function enviar(e: FormEvent) {
    e.preventDefault();
    setAviso("");
    const r = aEntrada(b);
    if (!r.ok) {
      setErrores(r.errores);
      setAviso("Hay datos para revisar.");
      return;
    }
    setErrores({});
    guardar.mutate(r.datos, {
      onSuccess: (guardada) => {
        setAviso("Guardado. Ya se ve en el sitio.");
        if (!propiedad) void navegar(`/panel/propiedades/${guardada.id}`, { replace: true });
      },
      onError: (err) => setAviso(mensajeDeError(err)),
    });
  }

  async function subirFotos(e: ChangeEvent<HTMLInputElement>) {
    const elegidas = [...(e.target.files ?? [])];
    e.target.value = "";
    for (const f of elegidas) {
      try {
        const { url } = await subir.mutateAsync(f);
        setB((x) => ({ ...x, fotos: [...x.fotos, { url, alt: x.titulo }] }));
      } catch (err) {
        setAviso(`${f.name}: ${mensajeDeError(err)}`);
      }
    }
  }

  const moverFoto = (i: number, d: -1 | 1) =>
    setB((x) => {
      const fotos = [...x.fotos];
      const [f] = fotos.splice(i, 1);
      fotos.splice(i + d, 0, f!);
      return { ...x, fotos };
    });

  const conCasa = b.tipo !== "terreno" && b.tipo !== "campo" && b.tipo !== "chacra";
  const exito = guardar.isSuccess && aviso.startsWith("Guardado");

  return (
    <form onSubmit={enviar} noValidate>
      <div className={estilos.encabezado}>
        <div>
          <h1>{propiedad ? "Editar propiedad" : "Nueva propiedad"}</h1>
          {propiedad && (
            <p>
              #{propiedad.id} ·{" "}
              <a href={rutaPropiedad(propiedad)} target="_blank" rel="noopener" className={estilos.enlace}>
                Ver en el sitio
              </a>
              {propiedad.operacion === "loteo" && (
                <>
                  {" · "}
                  <Link to={`/panel/loteos/${propiedad.id}`} className={estilos.enlace}>
                    Lotes y plano
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
        <div className={estilos.acciones}>
          <BotonLink to="/panel/propiedades" variante="secundario">
            Volver
          </BotonLink>
          <Boton type="submit" disabled={guardar.isPending}>
            {guardar.isPending ? "Guardando…" : "Guardar"}
          </Boton>
        </div>
      </div>

      <p className={exito ? estilos.exito : estilos.error} role="status" aria-live="polite">
        {aviso}
      </p>

      <div className={propio.grilla}>
        <section className={`${estilos.tarjeta} ${propio.seccion}`}>
          <h2>Datos principales</h2>
          <CampoTexto
            etiqueta="Título"
            value={b.titulo}
            onChange={alEscribir("titulo")}
            error={errores.titulo}
            maxLength={140}
          />
          <div className={propio.fila3}>
            <CampoSelect etiqueta="Operación" value={b.operacion} onChange={alEscribir("operacion")}>
              {OPERACIONES.map((o) => (
                <option key={o} value={o}>
                  {ETIQUETA_OPERACION[o]}
                </option>
              ))}
            </CampoSelect>
            <CampoSelect etiqueta="Tipo" value={b.tipo} onChange={alEscribir("tipo")}>
              {TIPOS_PROPIEDAD.map((t) => (
                <option key={t} value={t}>
                  {ETIQUETA_TIPO[t]}
                </option>
              ))}
            </CampoSelect>
            <CampoSelect etiqueta="Estado" value={b.estado} onChange={alEscribir("estado")}>
              {ESTADOS_PROPIEDAD.map((s) => (
                <option key={s} value={s}>
                  {ETIQUETA_ESTADO_PROPIEDAD[s]}
                </option>
              ))}
            </CampoSelect>
          </div>
          <div className={propio.fila3}>
            <CampoTexto
              etiqueta="Localidad"
              value={b.localidad}
              onChange={alEscribir("localidad")}
              error={errores.localidad}
            />
            <CampoTexto etiqueta="Barrio" value={b.barrio} onChange={alEscribir("barrio")} />
            <CampoTexto
              etiqueta="Dirección"
              value={b.direccion}
              onChange={alEscribir("direccion")}
              ayuda="No se muestra el punto exacto en el mapa."
            />
          </div>
          <CampoAreaTexto
            etiqueta="Descripción"
            value={b.descripcion}
            onChange={alEscribir("descripcion")}
            error={errores.descripcion}
            ayuda="Texto simple. Separá los párrafos con una línea en blanco."
            maxLength={8000}
          />
          <Casilla
            etiqueta="Destacada en el inicio"
            checked={b.destacada}
            onChange={(e) => poner("destacada", e.target.checked)}
          />
        </section>

        <section className={`${estilos.tarjeta} ${propio.seccion}`}>
          <h2>Precio y medidas</h2>
          <Casilla
            etiqueta="Precio a consultar (no se publica)"
            checked={b.consultar}
            onChange={(e) => poner("consultar", e.target.checked)}
          />
          {!b.consultar && (
            <div className={propio.fila2}>
              <CampoTexto
                etiqueta={b.operacion === "alquiler" ? "Precio por mes" : "Precio"}
                inputMode="decimal"
                value={b.monto}
                onChange={alEscribir("monto")}
                error={errores.monto}
              />
              <CampoSelect etiqueta="Moneda" value={b.moneda} onChange={alEscribir("moneda")}>
                {MONEDAS.map((m) => (
                  <option key={m} value={m}>
                    {m === "USD" ? "Dólares (US$)" : "Pesos ($)"}
                  </option>
                ))}
              </CampoSelect>
            </div>
          )}
          <div className={propio.fila2}>
            <CampoTexto
              etiqueta="Terreno (m²)"
              inputMode="decimal"
              value={b.sup_terreno}
              onChange={alEscribir("sup_terreno")}
              error={errores.sup_terreno}
            />
            {conCasa && (
              <CampoTexto
                etiqueta="Cubierta (m²)"
                inputMode="decimal"
                value={b.sup_cubierta}
                onChange={alEscribir("sup_cubierta")}
                error={errores.sup_cubierta}
              />
            )}
          </div>
          {conCasa && (
            <div className={propio.fila2}>
              <CampoTexto
                etiqueta="Dormitorios"
                inputMode="numeric"
                value={b.dormitorios}
                onChange={alEscribir("dormitorios")}
                error={errores.dormitorios}
              />
              <CampoTexto
                etiqueta="Baños"
                inputMode="numeric"
                value={b.banos}
                onChange={alEscribir("banos")}
                error={errores.banos}
              />
            </div>
          )}
          {conCasa && (
            <Casilla
              etiqueta="Cochera"
              checked={b.cochera}
              onChange={(e) => poner("cochera", e.target.checked)}
            />
          )}
          <fieldset className={propio.servicios}>
            <legend>Servicios</legend>
            {SERVICIOS.map((s) => (
              <Casilla
                key={s}
                etiqueta={ETIQUETA_SERVICIO[s]}
                checked={b.servicios.includes(s)}
                onChange={(e) =>
                  poner(
                    "servicios",
                    e.target.checked ? [...b.servicios, s] : b.servicios.filter((x) => x !== s),
                  )
                }
              />
            ))}
          </fieldset>
          <h3 className={propio.subtitulo}>Zona en el mapa (opcional)</h3>
          <div className={propio.fila2}>
            <CampoTexto
              etiqueta="Latitud"
              inputMode="decimal"
              value={b.lat}
              onChange={alEscribir("lat")}
              error={errores.lat}
            />
            <CampoTexto etiqueta="Longitud" inputMode="decimal" value={b.lon} onChange={alEscribir("lon")} />
          </div>
          <p className={estilos.suave}>
            En Google Maps: clic derecho sobre el lugar y se copian las dos coordenadas. El sitio muestra solo
            la zona aproximada.
          </p>
        </section>

        <section className={`${estilos.tarjeta} ${propio.seccion} ${propio.ancho}`}>
          <div className={estilos.barraHerramientas}>
            <h2>Fotos</h2>
            <Boton
              variante="secundario"
              tamano="chico"
              onClick={() => archivo.current?.click()}
              disabled={subir.isPending}
            >
              {subir.isPending ? "Subiendo…" : "Subir fotos"}
            </Boton>
            <input
              ref={archivo}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              hidden
              onChange={(e) => void subirFotos(e)}
            />
          </div>
          <p className={estilos.suave}>JPG, PNG o WebP de hasta 8 MB. La primera es la portada.</p>
          {errores.fotos && <p className={estilos.error}>{errores.fotos}</p>}
          <ol className={propio.fotos}>
            {b.fotos.map((f, i) => (
              <li key={f.url} className={propio.foto}>
                <img src={f.url} alt="" loading="lazy" />
                <CampoTexto
                  etiqueta={`Descripción de la foto ${i + 1}`}
                  value={f.alt}
                  maxLength={200}
                  onChange={(e) =>
                    poner(
                      "fotos",
                      b.fotos.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)),
                    )
                  }
                />
                <div className={estilos.acciones}>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    disabled={i === 0}
                    onClick={() => moverFoto(i, -1)}
                  >
                    Antes
                  </Boton>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    disabled={i === b.fotos.length - 1}
                    onClick={() => moverFoto(i, 1)}
                  >
                    Después
                  </Boton>
                  <Boton
                    variante="fantasma"
                    tamano="chico"
                    onClick={() =>
                      poner(
                        "fotos",
                        b.fotos.filter((_, j) => j !== i),
                      )
                    }
                  >
                    Quitar
                  </Boton>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </form>
  );
}
