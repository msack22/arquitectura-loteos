import { ContactoWhatsApp } from "../componentes/ContactoWhatsApp";
import { EncabezadoPagina } from "../componentes/EncabezadoPagina";
import { ImagenMarca } from "../componentes/ImagenMarca";
import estilos from "./Institucional.module.css";

const SERVICIOS = [
  {
    titulo: "Diseño",
    texto:
      "Escuchamos qué necesitás y lo convertimos en una idea: croquis, anteproyecto y renders para decidir con claridad.",
  },
  {
    titulo: "Proyecto",
    texto:
      "Documentación completa para construir y para los permisos: planos, cómputo, presupuesto y pliegos.",
  },
  {
    titulo: "Dirección de obra",
    texto:
      "Seguimos la obra de cerca: control de calidad, certificados de avance, gastos y comunicación con cada gremio.",
  },
];

// Etapas habituales de un encargo profesional (Colegio de Arquitectos de Entre Ríos y Municipio).
const ETAPAS = [
  ["Primera reunión", "Visitamos el terreno, conocemos tu idea, tus tiempos y tu presupuesto."],
  ["Anteproyecto", "Proponemos la distribución, la imagen y un costo estimado de la obra."],
  ["Proyecto y documentación", "Planos, detalles y cómputo para presupuestar con precisión."],
  ["Permisos", "Visado del Colegio y permiso de obra municipal. Nos ocupamos de los trámites."],
  ["Dirección de obra", "Acompañamos la construcción con visitas, certificados y seguimiento de gastos."],
  ["Final de obra", "Planos conforme a obra y trámite de final ante el Municipio."],
] as const;

const OBRAS = [
  { foto: "demo-5.jpg", texto: "Vivienda unifamiliar" },
  { foto: "venta-2.jpg", texto: "Vivienda en dos plantas" },
  { foto: "demo-2.jpg", texto: "Dúplex" },
  { foto: "alquiler.jpg", texto: "Viviendas agrupadas" },
];

export function Arquitectura() {
  return (
    <>
      <title>Arquitectura e Ingeniería | Estudios Asociados</title>
      <meta
        name="description"
        content="Arquitectos e ingenieros en Gualeguaychú: diseño, proyecto y dirección de obra con 20 años de trayectoria."
      />
      <EncabezadoPagina
        titulo="Arquitectura e Ingeniería"
        antetitulo="20 años de trayectoria"
        bajada="Somos un equipo de arquitectos e ingenieros que te acompaña en el diseño, el proyecto y la dirección de tu obra, sea cual sea la escala."
        foto="demo-5.jpg"
      />

      <section className={`contenedor ${estilos.seccion}`} aria-labelledby="titulo-servicios">
        <h2 id="titulo-servicios" className={estilos.h2}>
          Un servicio integral
        </h2>
        <div className={estilos.tarjetas}>
          {SERVICIOS.map((s) => (
            <article key={s.titulo} className={estilos.tarjeta}>
              <h3>{s.titulo}</h3>
              <p>{s.texto}</p>
            </article>
          ))}
        </div>
      </section>

      <section className={estilos.franja} aria-labelledby="titulo-etapas">
        <div className="contenedor">
          <h2 id="titulo-etapas" className={estilos.h2}>
            Cómo trabajamos
          </h2>
          <ol className={estilos.etapas}>
            {ETAPAS.map(([titulo, texto]) => (
              <li key={titulo}>
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`contenedor ${estilos.seccion}`} aria-labelledby="titulo-obras">
        <h2 id="titulo-obras" className={estilos.h2}>
          Proyectos
        </h2>
        <ul className={estilos.obras}>
          {OBRAS.map((o) => (
            <li key={o.foto}>
              <ImagenMarca archivo={o.foto} alt={o.texto} className={estilos.obraFoto} />
              <span>{o.texto}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={`contenedor ${estilos.llamado}`} aria-labelledby="titulo-llamado">
        <h2 id="titulo-llamado" className={estilos.h2}>
          ¿Tenés un proyecto en mente?
        </h2>
        <p>Contanos qué querés construir y coordinamos una primera reunión.</p>
        <ContactoWhatsApp
          mensaje="Hola, quiero consultar por un proyecto de arquitectura."
          texto="Contanos tu proyecto"
        />
      </section>
    </>
  );
}
