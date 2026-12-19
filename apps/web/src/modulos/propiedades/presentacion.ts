import {
  ETIQUETA_ESTADO_PROPIEDAD,
  ETIQUETA_OPERACION,
  rutaPropiedad,
  type Operacion,
  type Propiedad,
} from "@asociados/shared";
import type { PropsTarjetaPropiedad } from "../../componentes/TarjetaPropiedad";

const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** "US$ 210.000", "$ 550.000 / mes", "Consultar". */
export function precioTexto(p: Pick<Propiedad, "precio" | "operacion" | "tipo">): string {
  if (!p.precio) return "Consultar";
  const monto = `${p.precio.moneda === "USD" ? "US$" : "$"} ${numero.format(p.precio.monto)}`;
  if (p.operacion !== "alquiler") return monto;
  return `${monto} / ${p.tipo === "turistico" ? "noche" : "mes"}`;
}

export const ubicacionTexto = (p: Pick<Propiedad, "barrio" | "localidad">) =>
  [p.barrio, p.localidad].filter(Boolean).join(", ");

export const m2 = (n: number) => `${numero.format(n)} m²`;

export function datosCortos(p: Propiedad): string[] {
  const datos: string[] = [];
  const superficie = p.superficie_cubierta_m2 ?? p.superficie_terreno_m2;
  if (superficie) datos.push(m2(superficie));
  if (p.dormitorios) datos.push(`${p.dormitorios} dorm.`);
  if (p.banos) datos.push(`${p.banos} ${p.banos === 1 ? "baño" : "baños"}`);
  if (p.cochera) datos.push("Cochera");
  return datos;
}

export function propsTarjeta(p: Propiedad): PropsTarjetaPropiedad {
  return {
    titulo: p.titulo,
    ubicacion: ubicacionTexto(p),
    operacion: ETIQUETA_OPERACION[p.operacion],
    estado: p.estado === "disponible" ? undefined : ETIQUETA_ESTADO_PROPIEDAD[p.estado],
    precio: p.estado === "vendido" || p.estado === "alquilado" ? "—" : precioTexto(p),
    href: rutaPropiedad(p),
    foto: p.fotos[0],
    datos: datosCortos(p),
  };
}

/** Sección del sitio para cada operación (mismas URLs que el sitio actual). */
export const SECCION_OPERACION: Record<
  Operacion,
  { ruta: string; titulo: string; foto: string; bajada: string }
> = {
  venta: {
    ruta: "/venta",
    titulo: "Venta",
    foto: "venta-2.jpg",
    bajada: "Casas, departamentos, terrenos y más en Gualeguaychú y la zona.",
  },
  alquiler: {
    ruta: "/alquileres",
    titulo: "Alquileres",
    foto: "alquiler.jpg",
    bajada: "Viviendas, locales y alquileres turísticos.",
  },
  loteo: {
    ruta: "/loteos",
    titulo: "Loteos",
    foto: "loteos.jpg",
    bajada: "Elegí tu lote en el plano o recorrelo en 3D sobre el terreno real.",
  },
};

/**
 * Propiedades para la portada: disponibles o reservadas, de la operación y el tipo pedidos (vacío = todas),
 * primero las destacadas y después las más recientes.
 */
export function seleccionPortada(
  propiedades: readonly Propiedad[],
  { operacion, tipo }: { operacion: string; tipo: string },
  cantidad = 3,
): Propiedad[] {
  return propiedades
    .filter((p) => p.estado !== "vendido" && p.estado !== "alquilado")
    .filter((p) => (!operacion || p.operacion === operacion) && (!tipo || p.tipo === tipo))
    .sort((a, b) => Number(b.destacada) - Number(a.destacada) || b.id - a.id)
    .slice(0, cantidad);
}
