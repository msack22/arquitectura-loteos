import { ContactoWhatsApp } from "../componentes/ContactoWhatsApp";
import { EncabezadoPagina } from "../componentes/EncabezadoPagina";
import { RedesSociales } from "../componentes/RedesSociales";
import estilos from "./Institucional.module.css";

const PILARES = [
  [
    "Atención personalizada",
    "Cada consulta la atiende un profesional del estudio, con tiempo para escucharte.",
  ],
  ["Equipo interdisciplinario", "Arquitectos, ingenieros y asesores inmobiliarios trabajando juntos."],
  ["Todo en un lugar", "Comprar el terreno, proyectar la casa, construirla y venderla o alquilarla."],
] as const;

export function QuienesSomos() {
  return (
    <>
      <title>Quiénes somos | Estudios Asociados</title>
      <meta
        name="description"
        content="Estudios Asociados: arquitectura, construcción e inmobiliaria en Gualeguaychú desde hace 20 años."
      />
      <EncabezadoPagina
        titulo="Quiénes somos"
        antetitulo="Estudios Asociados"
        bajada="Arquitectura, construcción e inmobiliaria en Gualeguaychú, con atención profesional y cercana."
        foto="demo-2.jpg"
      />

      <section
        className={`contenedor ${estilos.seccion} ${estilos.historia}`}
        aria-labelledby="titulo-historia"
      >
        <div>
          <h2 id="titulo-historia" className={estilos.h2}>
            Nuestra historia
          </h2>
          <p>
            Hace 20 años que acompañamos a familias y empresas de Gualeguaychú en sus proyectos de
            arquitectura, construcción e inversión inmobiliaria.
          </p>
          <p>
            Trabajamos con un equipo diverso que nos permite responder a cada proyecto y a cada consulta, con
            el respeto y la calidez que nos caracterizan desde el primer día.
          </p>
        </div>
        <p className={estilos.dato}>
          <strong>20</strong>
          <span>años de trayectoria</span>
        </p>
      </section>

      <section className={estilos.franja} aria-labelledby="titulo-pilares">
        <div className="contenedor">
          <h2 id="titulo-pilares" className={estilos.h2}>
            Cómo trabajamos
          </h2>
          <div className={estilos.tarjetas}>
            {PILARES.map(([titulo, texto]) => (
              <article key={titulo} className={estilos.tarjeta}>
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={`contenedor ${estilos.llamado}`} aria-labelledby="titulo-contacto">
        <h2 id="titulo-contacto" className={estilos.h2}>
          Hablemos
        </h2>
        <p>Estamos en Gualeguaychú, Entre Ríos. Escribinos o seguinos en las redes.</p>
        <div className={estilos.acciones}>
          <ContactoWhatsApp mensaje="Hola, quiero hacer una consulta." />
          <RedesSociales className={estilos.redes} />
        </div>
      </section>
    </>
  );
}
