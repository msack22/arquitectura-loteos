import { useState } from "react";
import { BotonLink } from "../componentes/Boton";
import { Buscador, type CriteriosBusqueda } from "../componentes/Buscador";
import { CabeceraSeccion, Rotulo } from "../componentes/CabeceraSeccion";
import { EnlaceContacto } from "../componentes/EnlaceContacto";
import { ImagenMarca } from "../componentes/ImagenMarca";
import { TarjetaArea } from "../componentes/TarjetaArea";
import { TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
import { usePropiedades } from "../datos/propiedades";
import { propsTarjeta, seleccionPortada } from "../modulos/propiedades/presentacion";
import estilos from "./Inicio.module.css";

const AREAS = [
  {
    categoria: "01 — Inmobiliaria",
    titulo: "Propiedades",
    detalle: "Venta · Alquiler",
    href: "/venta",
    foto: "venta-2.jpg",
  },
  {
    categoria: "02 — Arquitectura e ingeniería",
    titulo: "Proyectos y obras",
    detalle: "Diseño · Dirección · Construcción",
    href: "/arquitectura-e-ingenieria",
    foto: "demo-2.jpg",
  },
  {
    categoria: "03 — Desarrollos",
    titulo: "Loteos",
    detalle: "Planificación · Desarrollo",
    href: "/loteos",
    foto: "loteos.jpg",
  },
];

const CIFRAS = [
  ["20+", "Años de trayectoria"],
  ["360°", "Mirada integral"],
  ["03", "Áreas de especialidad"],
] as const;

const PROYECTOS = [
  { categoria: "Arquitectura · Residencial", titulo: "Diseño pensado para habitar.", foto: "alquiler.jpg" },
  { categoria: "Obras · Desarrollos", titulo: "Ideas que toman forma.", foto: "demo-5.jpg" },
];

export function Inicio() {
  const { data: propiedades = [], isPending } = usePropiedades();
  const [criterios, setCriterios] = useState<CriteriosBusqueda>({ operacion: "", tipo: "" });
  const seleccion = seleccionPortada(propiedades, criterios);

  return (
    <>
      <title>Estudios Asociados | Arquitectura, inmobiliaria y desarrollos en Gualeguaychú</title>
      <meta
        name="description"
        content="Arquitectura, desarrollos e inmobiliaria en Gualeguaychú, Entre Ríos. Proyectos y obras, loteos y propiedades en venta y alquiler."
      />

      <section className={estilos.portada} aria-labelledby="titulo-portada">
        <div className={estilos.portadaTexto}>
          <p className={estilos.antetitulo}>Experiencia que construye futuro</p>
          <h1 id="titulo-portada" className={estilos.titulo}>
            Espacios para vivir.
            <br />
            <span className={estilos.destacado}>Proyectos</span> para trascender.
          </h1>
          <p className={estilos.bajada}>
            Integramos arquitectura, desarrollos e inmobiliaria para acompañar cada proyecto con una mirada
            profesional y cercana.
          </p>
          <div className={estilos.acciones}>
            <BotonLink to="/#servicios">Conocé nuestros servicios</BotonLink>
            <BotonLink to="/#propiedades" variante="secundario">
              Ver propiedades
            </BotonLink>
          </div>
        </div>
        <div className={estilos.portadaFoto}>
          <ImagenMarca archivo="demo-5.jpg" alt="" className={estilos.foto} prioridad />
          <p className={estilos.leyenda} aria-hidden="true">
            Arquitectura · Diseño · Calidad
          </p>
        </div>
      </section>

      <section className={`contenedor ${estilos.presentacion}`} aria-labelledby="titulo-presentacion">
        <Rotulo numero="01">Estudios Asociados</Rotulo>
        <div>
          <h2 id="titulo-presentacion" className={estilos.h2Presentacion}>
            Una mirada integral para cada espacio y cada proyecto.
          </h2>
          <p className={estilos.textoPresentacion}>
            Somos un equipo que reúne distintas disciplinas para pensar, desarrollar y concretar proyectos.
            Trabajamos conectando conocimiento técnico, visión inmobiliaria y atención personalizada, con el
            compromiso de acompañar cada etapa.
          </p>
        </div>
      </section>

      <section className={estilos.servicios} aria-labelledby="servicios">
        <div className="contenedor">
          <CabeceraSeccion
            id="servicios"
            numero="02"
            rotulo="Qué hacemos"
            titulo="Áreas de trabajo"
            bajada="Distintas especialidades, una misma forma de entender el trabajo: profesionalismo, compromiso y visión a largo plazo."
          />
          <div className={estilos.grillaAreas}>
            {AREAS.map((a) => (
              <TarjetaArea key={a.href} {...a} />
            ))}
          </div>
        </div>
      </section>

      <section className={`contenedor ${estilos.propiedades}`} aria-labelledby="propiedades">
        <CabeceraSeccion
          id="propiedades"
          numero="03"
          rotulo="Oportunidades"
          titulo="Propiedades destacadas"
          bajada="Una selección de propiedades para encontrar el espacio que estás buscando."
        />
        <Buscador onBuscar={setCriterios} />
        <div className={estilos.grillaPropiedades} aria-live="polite">
          {seleccion.map((p) => (
            <TarjetaPropiedad key={p.id} {...propsTarjeta(p)} />
          ))}
        </div>
        {!isPending && seleccion.length === 0 && (
          <p className={estilos.sinResultados}>
            No tenemos publicadas propiedades con esa combinación. Consultanos: puede que tengamos algo para
            vos.
          </p>
        )}
        <div className={estilos.centrado}>
          <EnlaceContacto variante="secundario" mensaje="Hola, quiero consultar por propiedades.">
            Consultar por propiedades
          </EnlaceContacto>
        </div>
      </section>

      <section className={estilos.cifras} aria-label="El estudio en números">
        <ul className={`contenedor ${estilos.grillaCifras}`}>
          {CIFRAS.map(([cifra, texto]) => (
            <li key={texto}>
              <strong>{cifra}</strong>
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={`contenedor ${estilos.proyectos}`} aria-labelledby="proyectos">
        <CabeceraSeccion
          id="proyectos"
          numero="04"
          rotulo="Experiencia"
          titulo="Proyectos que nos representan"
          bajada="Una selección visual de obras, espacios y desarrollos. Cada proyecto cuenta una historia."
        />
        <div className={estilos.grillaProyectos}>
          {PROYECTOS.map((p) => (
            <TarjetaArea key={p.foto} {...p} href="/arquitectura-e-ingenieria" grande />
          ))}
        </div>
      </section>

      <section className={estilos.nosotros} aria-labelledby="nosotros">
        <div className={`contenedor ${estilos.grillaNosotros}`}>
          <ImagenMarca archivo="venta-2.jpg" alt="" className={estilos.fotoNosotros} />
          <div>
            <Rotulo numero="05">Quiénes somos</Rotulo>
            <h2 id="nosotros" className={estilos.h2Nosotros}>
              Experiencia, conocimiento y compromiso.
            </h2>
            <p className={estilos.textoNosotros}>
              Estudios Asociados combina distintas áreas de conocimiento para brindar soluciones integrales.
              Nuestra trayectoria se construye en el trabajo cotidiano, la confianza y la búsqueda de calidad
              en cada proyecto.
            </p>
            <BotonLink to="/quienes-somos" variante="secundario">
              Conocé más sobre nosotros
            </BotonLink>
          </div>
        </div>
      </section>

      <section className={`contenedor ${estilos.seccionContacto}`} aria-labelledby="contacto">
        <div className={estilos.contacto}>
          <div>
            <h2 id="contacto" className={estilos.h2Contacto}>
              Hablemos de tu próximo proyecto.
            </h2>
            <p className={estilos.textoContacto}>Estamos para ayudarte a dar el siguiente paso.</p>
          </div>
          <EnlaceContacto variante="claro">
            Contactar al estudio <span aria-hidden="true">↗</span>
          </EnlaceContacto>
        </div>
      </section>
    </>
  );
}
