import { ETIQUETA_ORIGEN_CONSULTA, rutaPropiedad, type Consulta } from "@asociados/shared";
import { Link } from "react-router";
import { Tabla } from "../../componentes/Tabla";
import { useConsultasPanel } from "../../datos/panel";
import { usePropiedades } from "../../datos/propiedades";
import estilos from "../Panel.module.css";

const fechaHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

/** Cuántas consultas por propiedad en los últimos 30 días, de más a menos. */
function ranking(consultas: Consulta[]) {
  const desde = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const cuenta = new Map<number, number>();
  for (const c of consultas) {
    if (c.propiedad_id && new Date(c.fecha).getTime() >= desde) {
      cuenta.set(c.propiedad_id, (cuenta.get(c.propiedad_id) ?? 0) + 1);
    }
  }
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
}

export function Consultas() {
  const { data, isPending, error } = useConsultasPanel();
  const propiedades = usePropiedades().data ?? [];
  const porId = new Map(propiedades.map((p) => [p.id, p]));
  const consultas = data ?? [];
  const masConsultadas = ranking(consultas);

  return (
    <>
      <div className={estilos.encabezado}>
        <div>
          <h1>Consultas</h1>
          <p>
            Cada vez que alguien toca “Consultar por WhatsApp”. La conversación sigue en el WhatsApp del
            estudio; acá no se guardan datos de la persona.
          </p>
        </div>
      </div>
      {isPending ? (
        <p role="status">Cargando…</p>
      ) : error ? (
        <p className={estilos.error}>No pudimos cargar las consultas.</p>
      ) : consultas.length === 0 ? (
        <p>Todavía no hay consultas registradas.</p>
      ) : (
        <>
          {masConsultadas.length > 0 && (
            <section className={estilos.tarjeta} style={{ marginBottom: 20 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: 17 }}>Más consultadas (30 días)</h2>
              <ol style={{ margin: 0, paddingLeft: 20 }}>
                {masConsultadas.map(([id, n]) => (
                  <li key={id}>
                    {porId.get(id)?.titulo ?? `Propiedad #${id}`}: <strong>{n}</strong>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <Tabla titulo="Consultas">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Desde</th>
                <th>Propiedad</th>
                <th>Lote</th>
              </tr>
            </thead>
            <tbody>
              {consultas.map((c) => {
                const p = c.propiedad_id ? porId.get(c.propiedad_id) : undefined;
                return (
                  <tr key={c.id}>
                    <td>{fechaHora.format(new Date(c.fecha))}</td>
                    <td>{ETIQUETA_ORIGEN_CONSULTA[c.origen]}</td>
                    <td>
                      {p ? (
                        <Link to={rutaPropiedad(p)} target="_blank" className={estilos.enlace}>
                          {p.titulo}
                        </Link>
                      ) : c.propiedad_id ? (
                        `#${c.propiedad_id}`
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{c.lote_id ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </Tabla>
        </>
      )}
    </>
  );
}
