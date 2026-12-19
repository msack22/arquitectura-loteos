import {
  normalizar,
  rutaPropiedad,
  type EstadoLote,
  type Moneda,
  type Operacion,
  type Propiedad,
  type TarjetaPropiedad,
  type TipoPropiedad,
} from "@asociados/shared";
import { estadoVigente, type Loteo } from "../../loteos/dominio/lote.ts";

/**
 * Búsquedas del asistente sobre lo publicado. Funciones puras: lo vendido o alquilado nunca sale, y el modelo solo
 * ve lo que devuelven estas funciones (no arma consultas).
 */

const NO_DISPONIBLES = new Set(["vendido", "alquilado"]);
const disponible = (p: Propiedad) => !NO_DISPONIBLES.has(p.estado);

export interface FiltrosPropiedades {
  operacion?: Operacion | undefined;
  tipo?: TipoPropiedad | undefined;
  moneda?: Moneda | undefined;
  precio_min?: number | undefined;
  precio_max?: number | undefined;
  superficie_min?: number | undefined;
  superficie_max?: number | undefined;
  dormitorios_min?: number | undefined;
  /** Barrio, localidad o palabra de la dirección. */
  zona?: string | undefined;
  limite?: number | undefined;
}

const superficie = (p: Propiedad) => p.superficie_terreno_m2 ?? p.superficie_cubierta_m2;

export function resumenPropiedad(p: Propiedad) {
  return {
    id: p.id,
    titulo: p.titulo,
    operacion: p.operacion,
    tipo: p.tipo,
    estado: p.estado,
    precio: p.precio,
    superficie_terreno_m2: p.superficie_terreno_m2 ?? null,
    superficie_cubierta_m2: p.superficie_cubierta_m2 ?? null,
    dormitorios: p.dormitorios ?? null,
    barrio: p.barrio ?? null,
    localidad: p.localidad,
    url: rutaPropiedad(p),
  };
}

export function tarjetaPropiedad(p: Propiedad): TarjetaPropiedad {
  return {
    id: p.id,
    titulo: p.titulo,
    operacion: p.operacion,
    tipo: p.tipo,
    precio: p.precio,
    ubicacion: [p.barrio, p.localidad].filter(Boolean).join(", "),
    url: rutaPropiedad(p),
    foto: p.fotos[0]?.url ?? null,
  };
}

export function buscarPropiedades(propiedades: readonly Propiedad[], f: FiltrosPropiedades) {
  const zona = f.zona ? normalizar(f.zona) : null;
  const filtraPrecio = f.precio_min !== undefined || f.precio_max !== undefined;
  const encontradas = propiedades.filter((p) => {
    if (!disponible(p)) return false;
    if (f.operacion && p.operacion !== f.operacion) return false;
    if (f.tipo && p.tipo !== f.tipo) return false;
    if (filtraPrecio || f.moneda) {
      if (!p.precio) return false;
      if (f.moneda && p.precio.moneda !== f.moneda) return false;
      if (f.precio_min !== undefined && p.precio.monto < f.precio_min) return false;
      if (f.precio_max !== undefined && p.precio.monto > f.precio_max) return false;
    }
    const sup = superficie(p);
    if (f.superficie_min !== undefined && (sup === undefined || sup < f.superficie_min)) return false;
    if (f.superficie_max !== undefined && (sup === undefined || sup > f.superficie_max)) return false;
    if (f.dormitorios_min !== undefined && (p.dormitorios ?? 0) < f.dormitorios_min) return false;
    if (zona) {
      const donde = normalizar([p.barrio, p.localidad, p.direccion, p.titulo].filter(Boolean).join(" "));
      if (!zona.split(" ").every((palabra) => donde.includes(palabra))) return false;
    }
    return true;
  });
  // Primero las que tienen precio, de menor a mayor: ayuda a mostrar las más accesibles dentro del filtro.
  encontradas.sort((a, b) =>
    !a.precio || !b.precio ? (a.precio ? 0 : 1) - (b.precio ? 0 : 1) : a.precio.monto - b.precio.monto,
  );
  const limite = Math.min(f.limite ?? 6, 6);
  return { total: encontradas.length, resultados: encontradas.slice(0, limite) };
}

export interface FiltrosLotes {
  /** Nombre (o parte) del loteo. */
  loteo?: string | undefined;
  manzana?: string | undefined;
  estado?: Exclude<EstadoLote, "vendido"> | undefined;
  precio_min_usd?: number | undefined;
  precio_max_usd?: number | undefined;
  superficie_min?: number | undefined;
  superficie_max?: number | undefined;
  limite?: number | undefined;
}

export interface LoteoPublicado {
  propiedad: Propiedad;
  loteo: Loteo;
}

export function buscarLotes(loteos: readonly LoteoPublicado[], f: FiltrosLotes, hoy: string) {
  const nombre = f.loteo ? normalizar(f.loteo) : null;
  const resultados = loteos
    .filter(
      ({ propiedad, loteo }) =>
        !nombre || normalizar(`${loteo.datos.nombre} ${propiedad.titulo}`).includes(nombre),
    )
    .flatMap(({ propiedad, loteo }) =>
      loteo.lotes
        .map((l) => estadoVigente(l, hoy))
        .filter((l) => l.estado !== "vendido")
        .filter((l) => !f.estado || l.estado === f.estado)
        .filter((l) => !f.manzana || normalizar(l.manzana) === normalizar(f.manzana))
        .filter((l) => f.precio_min_usd === undefined || l.precio_usd >= f.precio_min_usd)
        .filter((l) => f.precio_max_usd === undefined || l.precio_usd <= f.precio_max_usd)
        .filter((l) => f.superficie_min === undefined || l.superficie_m2 >= f.superficie_min)
        .filter((l) => f.superficie_max === undefined || l.superficie_m2 <= f.superficie_max)
        .map((l) => ({
          loteo: loteo.datos.nombre,
          propiedad_id: propiedad.id,
          lote_id: l.id,
          manzana: l.manzana,
          lote: l.lote,
          superficie_m2: l.superficie_m2,
          precio_usd: l.precio_usd,
          estado: l.estado,
          url: rutaPropiedad(propiedad),
        })),
    )
    .sort((a, b) => a.precio_usd - b.precio_usd);
  const limite = Math.min(f.limite ?? 8, 10);
  return { total: resultados.length, resultados: resultados.slice(0, limite) };
}

export function fichaPropiedad(p: Propiedad) {
  return {
    ...resumenPropiedad(p),
    direccion: p.direccion ?? null,
    banos: p.banos ?? null,
    cochera: p.cochera,
    servicios: p.servicios,
    descripcion: p.descripcion.slice(0, 1500),
  };
}

export function verPropiedad(propiedades: readonly Propiedad[], id: number) {
  const p = propiedades.find((x) => x.id === id);
  if (!p || !disponible(p))
    return { encontrada: false as const, mensaje: "No hay una propiedad disponible con ese id." };
  return { encontrada: true as const, propiedad: fichaPropiedad(p) };
}

export function comparar(propiedades: readonly Propiedad[], ids: number[]) {
  const encontradas = ids
    .map((id) => propiedades.find((p) => p.id === id))
    .filter((p): p is Propiedad => !!p && disponible(p));
  return {
    // Sin la descripción: la comparación va por datos.
    propiedades: encontradas.map((p) => ({ ...fichaPropiedad(p), descripcion: undefined })),
    no_encontradas: ids.filter((id) => !encontradas.some((p) => p.id === id)),
  };
}
