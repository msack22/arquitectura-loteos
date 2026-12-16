import { useState } from "react";
import { useNavigate } from "react-router";
import { BotonEnlace } from "../componentes/Boton";
import { Buscador } from "../componentes/Buscador";
import { ImagenMarca } from "../componentes/ImagenMarca";
import { Pestanas } from "../componentes/Pestanas";
import { TarjetaCategoria, TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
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

// Datos de ejemplo hasta el Sprint 3 (las propiedades reales vendrán de la API).
const EJEMPLOS = [1, 2, 3].map((n) => ({
  titulo: `Propiedad de ejemplo ${n}`,
  ubicacion: "Gualeguaychú",
  foto: n === 1 ? "venta-2.jpg" : n === 2 ? "loteos.jpg" : "alquiler.jpg",
}));

export function Inicio() {
  const navegar = useNavigate();
  const [operacion, setOperacion] = useState<Operacion>("venta");
  const etiqueta = OPERACIONES.find((o) => o.id === operacion)?.etiqueta ?? "";

  return (
    <>
      <section className={estilos.portada}>
        <ImagenMarca archivo="loteos.jpg" alt="" className={estilos.portadaFoto} />
        <div className={estilos.velo} />
        <div className={`contenedor ${estilos.portadaContenido}`}>
          <p className={estilos.antetitulo}>Gualeguaychú · 20 años de trayectoria</p>
          <h1 className={estilos.titulo}>Tu lugar para vivir</h1>
          <p className={estilos.bajada}>
            Arquitectura, construcción e inmobiliaria con atención profesional y personalizada.
          </p>
          <Buscador
            onBuscar={(c) =>
              navegar(
                `/${c.operacion === "alquiler" ? "alquileres" : c.operacion === "loteo" ? "loteos" : "venta"}?tipo=${encodeURIComponent(c.tipo)}&zona=${encodeURIComponent(c.zona)}`,
              )
            }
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
          {EJEMPLOS.map((p) => (
            <TarjetaPropiedad key={p.titulo} {...p} operacion={etiqueta} precio="Consultar" href="#" />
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
            <BotonEnlace href="/loteos">Ver loteos en 3D</BotonEnlace>
          </div>
        </div>
      </section>
    </>
  );
}
