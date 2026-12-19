import type { PlantillaTramite, PlantillaTramiteEntrada } from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoAreaTexto, CampoTexto } from "../../componentes/Campo";
import { mensajeDeError } from "../../datos/api";
import {
  useCargarPlantillasIniciales,
  useGuardarPlantilla,
  usePlantillasTramite,
} from "../../datos/tramites";
import estilos from "../Panel.module.css";
import propio from "./Proyectos.module.css";

const VACIA: PlantillaTramiteEntrada = {
  municipio: "Gualeguaychú",
  nombre: "",
  ente: "",
  descripcion: null,
  requisitos: [],
  vigencia_dias: null,
  activa: true,
};

/**
 * Lo que pide cada municipio o ente. Se edita acá porque cambia seguido; los trámites ya creados guardan la copia
 * de cuando se crearon.
 */
export function PlantillasTramite() {
  const { data, isPending, error } = usePlantillasTramite();
  const cargar = useCargarPlantillasIniciales();
  const [editando, setEditando] = useState<number | "nueva" | null>(null);
  const hayGualeguaychu = data?.some((p) => p.municipio === "Gualeguaychú");

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Plantillas de trámites</h1>
          <p>
            Lo que pide cada municipio o ente. Si cambia un requisito, editalo acá: los trámites nuevos salen
            con lo actualizado. <Link to="/panel/tramites">Volver a trámites</Link>
          </p>
        </div>
        <div className={estilos.acciones}>
          {data && !hayGualeguaychu && (
            <Boton variante="secundario" onClick={() => cargar.mutate()} disabled={cargar.isPending}>
              Cargar las de Gualeguaychú
            </Boton>
          )}
          <Boton onClick={() => setEditando("nueva")} disabled={editando === "nueva"}>
            Nueva plantilla
          </Boton>
        </div>
      </div>
      {cargar.error && <p className={estilos.error}>{mensajeDeError(cargar.error)}</p>}
      {editando === "nueva" && <Editor plantilla={null} alTerminar={() => setEditando(null)} />}
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>{mensajeDeError(error)}</p>
      ) : data.length === 0 ? (
        <p className={estilos.suave}>
          Todavía no hay plantillas. Podés cargar las de Gualeguaychú como punto de partida y corregirlas.
        </p>
      ) : (
        <ul className={propio.plantillas}>
          {data.map((p) =>
            editando === p.id ? (
              <li key={p.id}>
                <Editor plantilla={p} alTerminar={() => setEditando(null)} />
              </li>
            ) : (
              <li key={p.id} className={`${estilos.tarjeta} ${propio.seccion}`} data-activa={p.activa}>
                <div className={propio.cabeceraPlantilla}>
                  <div>
                    <h2>{p.nombre}</h2>
                    <p className={estilos.suave}>
                      {p.municipio} · {p.ente}
                      {p.vigencia_dias && ` · vence a los ${p.vigencia_dias} días de presentado`}
                      {!p.activa && " · desactivada"}
                    </p>
                  </div>
                  <Boton variante="secundario" tamano="chico" onClick={() => setEditando(p.id)}>
                    Editar
                  </Boton>
                </div>
                {p.descripcion && <p>{p.descripcion}</p>}
                {p.requisitos.length > 0 && (
                  <ul className={propio.listaRequisitos}>
                    {p.requisitos.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
              </li>
            ),
          )}
        </ul>
      )}
    </>
  );
}

function Editor({ plantilla, alTerminar }: { plantilla: PlantillaTramite | null; alTerminar: () => void }) {
  const guardar = useGuardarPlantilla();
  const inicial = plantilla ?? { ...VACIA, id: null, revision: 1 };
  const [d, setD] = useState({
    municipio: inicial.municipio,
    nombre: inicial.nombre,
    ente: inicial.ente,
    descripcion: inicial.descripcion ?? "",
    requisitos: inicial.requisitos.join("\n"),
    vigencia: inicial.vigencia_dias ? String(inicial.vigencia_dias) : "",
    activa: inicial.activa,
  });
  const [mensaje, setMensaje] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    setMensaje("");
    if (!d.municipio.trim() || !d.nombre.trim() || !d.ente.trim()) {
      return setMensaje("Completá el municipio, el nombre y el ente.");
    }
    const vigencia = d.vigencia.trim() ? Number(d.vigencia) : null;
    if (vigencia !== null && !(Number.isInteger(vigencia) && vigencia >= 1 && vigencia <= 3650)) {
      return setMensaje("La vigencia va en días, entre 1 y 3650.");
    }
    const requisitos = [
      ...new Set(
        d.requisitos
          .split("\n")
          .map((r) => r.trim())
          .filter(Boolean),
      ),
    ];
    guardar.mutate(
      {
        id: plantilla?.id ?? null,
        revision: inicial.revision,
        datos: {
          municipio: d.municipio,
          nombre: d.nombre,
          ente: d.ente,
          descripcion: d.descripcion || null,
          requisitos,
          vigencia_dias: vigencia,
          activa: d.activa,
        },
      },
      { onSuccess: alTerminar, onError: (err) => setMensaje(mensajeDeError(err)) },
    );
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      className={`${estilos.tarjeta} ${propio.seccion} ${propio.respaldo}`}
      aria-label={plantilla ? `Editar ${plantilla.nombre}` : "Nueva plantilla"}
    >
      <h2>{plantilla ? `Editar: ${plantilla.nombre}` : "Nueva plantilla"}</h2>
      <div className={propio.fila}>
        <CampoTexto
          etiqueta="Nombre del trámite"
          value={d.nombre}
          maxLength={120}
          onChange={(e) => setD({ ...d, nombre: e.target.value })}
        />
        <CampoTexto
          etiqueta="Ente"
          value={d.ente}
          maxLength={120}
          onChange={(e) => setD({ ...d, ente: e.target.value })}
        />
        <CampoTexto
          etiqueta="Municipio"
          value={d.municipio}
          maxLength={80}
          onChange={(e) => setD({ ...d, municipio: e.target.value })}
        />
        <CampoTexto
          etiqueta="Vence a los (días)"
          inputMode="numeric"
          placeholder="No vence"
          value={d.vigencia}
          onChange={(e) => setD({ ...d, vigencia: e.target.value })}
        />
      </div>
      <CampoAreaTexto
        etiqueta="Descripción"
        value={d.descripcion}
        maxLength={600}
        rows={2}
        onChange={(e) => setD({ ...d, descripcion: e.target.value })}
      />
      <CampoAreaTexto
        etiqueta="Requisitos (uno por renglón)"
        value={d.requisitos}
        rows={5}
        onChange={(e) => setD({ ...d, requisitos: e.target.value })}
      />
      <label className={propio.casilla}>
        <input
          type="checkbox"
          checked={d.activa}
          onChange={(e) => setD({ ...d, activa: e.target.checked })}
        />
        Activa (se ofrece al agregar un trámite)
      </label>
      <div className={estilos.acciones}>
        <Boton type="submit" disabled={guardar.isPending}>
          Guardar
        </Boton>
        <Boton type="button" variante="fantasma" onClick={alTerminar}>
          Cancelar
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
