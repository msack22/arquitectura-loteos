import { filtrosAParametros, OperacionSchema } from "@asociados/shared";
import { useState } from "react";
import { useNavigate } from "react-router";
import { BotonLink } from "../componentes/Boton";
import { Buscador } from "../componentes/Buscador";
import { ImagenMarca } from "../componentes/ImagenMarca";
import { Pestanas } from "../componentes/Pestanas";
import { TarjetaCategoria, TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
import { usePropiedades } from "../datos/propiedades";
import { propsTarjeta, SECCION_OPERACION } from "../modulos/propiedades/presentacion";
import estilos from "./Inicio.module.css";

const CATEGORIAS = [
  {
    rotulo: "Arquitectura e ingeniería",
    texto: "Diseños y proyectos a medida",
    href: "/arquitectura-e-ingenieria",
    foto: "demo-5.jpg",
  },
  { rotulo: "Loteos", texto: "El lugar donde construir tu sueño", href: "/loteos", foto: "loteos.jpg" },
  { rotulo: "Venta", texto: "La propiedad que estás buscando", href: "/venta", foto: "venta-2.jpg" },
  { rotulo: "Alquiler", texto: "Un lugar perfecto para vos", href: "/alquileres", foto: "alquiler.jpg" },
];

const OPERACIONES = [
  { id: "venta", etiqueta: "Venta" },
  { id: "loteo", etiqueta: "Loteos" },
  { id: "alquiler", etiqueta: "Alquiler" },
] as const;
type Operacion = (typeof OPERACIONES)[number]["id"];

export function Inicio() {
  const navegar = useNavigate();
  const [operacion, setOperacion] = useState<Operacion>("venta");
  const etiqueta = OPERACIONES.find((o) => o.id === operacion)?.etiqueta ?? "";
  const { data: propiedades = [] } = usePropiedades();
  const deOperacion = propiedades.filter((p) => p.operacion === operacion && p.estado !== "vendido");
  // Primero las marcadas como destacadas; si no hay, las más recientes.
  const destacadas = [...deOperacion]
    .sort((a, b) => Number(b.destacada) - Number(a.destacada) || b.id - a.id)
    .slice(0, 3);

  return (
    <>
      <title>Estudios Asociados | Arquitectura, loteos, venta y alquileres en Gualeguaychú</title>
      <meta
        name="description"
        content="Arquitectura, construcción e inmobiliaria en Gualeguaychú. Loteos con plano interactivo, propiedades en venta y alquiler."
      />
      <section className={estilos.portada}>
        <ImagenMarca archivo="loteos.jpg" alt="" className={estilos.portadaFoto} prioridad />
        <div className={estilos.velo} />
        <div className={`contenedor ${estilos.portadaContenido}`}>
          <p className={estilos.antetitulo}>Gualeguaychú · 20 años de trayectoria</p>
          <h1 className={estilos.titulo}>Tu lugar para vivir</h1>
          <p className={estilos.bajada}>
            Arquitectura, construcción e inmobiliaria con atención profesional y personalizada.
          </p>
          <Buscador
            onBuscar={(c) => {
              const seccion = SECCION_OPERACION[OperacionSchema.catch("venta").parse(c.operacion)];
              const consulta = filtrosAParametros({ tipo: c.tipo, q: c.zona });
              navegar(`${seccion.ruta}${consulta.size ? `?${consulta}` : ""}`);
            }}
          />
        </div>
      </section>

      <section className={`contenedor ${estilos.seccion}`} aria-label="Servicios">
        <div className={estilos.grillaCategorias}>
          {CATEGORIAS.map((c) => (
            <TarjetaCategoria key={c.href} {...c} />
          ))}
        </div>
      </section>

      <section className={`contenedor ${estilos.seccion}`} aria-labelledby="destacadas">
        <div className={estilos.cabecera}>
          <div>
            <p className={estilos.rotulo}>Propiedades destacadas</p>
            <h2 id="destacadas" className={estilos.h2}>
              {etiqueta}
            </h2>
          </div>
          <Pestanas
            etiqueta="Tipo de operación"
            opciones={OPERACIONES}
            valor={operacion}
            onCambiar={setOperacion}
          />
        </div>
        <div className={estilos.grillaPropiedades}>
          {destacadas.map((p) => (
            <TarjetaPropiedad key={p.id} {...propsTarjeta(p)} />
          ))}
        </div>
      </section>

      <section className={estilos.banda}>
        <div className={`contenedor ${estilos.bandaFila}`}>
          <div className={estilos.bandaTexto}>
            <p className={estilos.rotuloClaro}>Nuevo</p>
            <h2 className={estilos.bandaTitulo}>Recorré el loteo en 3D y elegí tu terreno</h2>
            <p className={estilos.bandaBajada}>
              Mirá cada lote sobre el terreno real, con su superficie, precio y disponibilidad.
            </p>
            <BotonLink to="/loteos">Ver loteos</BotonLink>
          </div>
        </div>
      </section>
    </>
  );
}
