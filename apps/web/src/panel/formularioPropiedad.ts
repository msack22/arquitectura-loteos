import {
  PropiedadEntradaSchema,
  type Moneda,
  type Operacion,
  type Propiedad,
  type PropiedadEntrada,
  type Servicio,
  type TipoPropiedad,
  type EstadoPropiedad,
} from "@asociados/shared";

/** El formulario trabaja con texto (lo que hay en cada campo); recién al guardar se convierte y valida. */
export interface Borrador {
  titulo: string;
  operacion: Operacion;
  tipo: TipoPropiedad;
  estado: EstadoPropiedad;
  localidad: string;
  barrio: string;
  direccion: string;
  consultar: boolean;
  monto: string;
  moneda: Moneda;
  sup_terreno: string;
  sup_cubierta: string;
  dormitorios: string;
  banos: string;
  cochera: boolean;
  servicios: Servicio[];
  descripcion: string;
  fotos: { url: string; alt: string }[];
  lat: string;
  lon: string;
  destacada: boolean;
}

const texto = (n: number | undefined | null) => (n === undefined || n === null ? "" : String(n));

export function aBorrador(p?: Propiedad): Borrador {
  return {
    titulo: p?.titulo ?? "",
    operacion: p?.operacion ?? "venta",
    tipo: p?.tipo ?? "casa",
    estado: p?.estado ?? "disponible",
    localidad: p?.localidad ?? "Gualeguaychú",
    barrio: p?.barrio ?? "",
    direccion: p?.direccion ?? "",
    consultar: p ? p.precio === null : false,
    monto: texto(p?.precio?.monto),
    moneda: p?.precio?.moneda ?? "USD",
    sup_terreno: texto(p?.superficie_terreno_m2),
    sup_cubierta: texto(p?.superficie_cubierta_m2),
    dormitorios: texto(p?.dormitorios),
    banos: texto(p?.banos),
    cochera: p?.cochera ?? false,
    servicios: p?.servicios ?? [],
    descripcion: p?.descripcion ?? "",
    fotos: p?.fotos ?? [],
    lat: texto(p?.ubicacion?.lat),
    lon: texto(p?.ubicacion?.lon),
    destacada: p?.destacada ?? false,
  };
}

/**
 * Montos y medidas como se escriben acá: "95.000" y "1.234,5" (punto de miles, coma decimal); también "1234.5".
 * "" → undefined. Lo que no es número queda como NaN y lo rechaza Zod.
 */
export function numero(v: string): number | undefined {
  const limpio = v.trim().replaceAll(" ", "");
  if (!limpio) return undefined;
  if (limpio.includes(",")) return Number(limpio.replaceAll(".", "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio)) return Number(limpio.replaceAll(".", ""));
  return Number(limpio);
}

/** Coordenadas: el punto siempre es decimal ("-33.0103"); se acepta coma ("-33,0103"). */
function coordenada(v: string): number | undefined {
  const limpio = v.trim();
  return limpio ? Number(limpio.replace(",", ".")) : undefined;
}
const opcional = (v: string) => v.trim() || undefined;

export type ErroresFormulario = Partial<Record<keyof Borrador, string>>;

/** A qué campo del formulario corresponde cada dato que valida Zod. */
const CAMPO_DEL_FORMULARIO: Record<string, keyof Borrador> = {
  precio: "monto",
  superficie_terreno_m2: "sup_terreno",
  superficie_cubierta_m2: "sup_cubierta",
  ubicacion: "lat",
};

export function aEntrada(
  b: Borrador,
): { ok: true; datos: PropiedadEntrada } | { ok: false; errores: ErroresFormulario } {
  const lat = coordenada(b.lat);
  const lon = coordenada(b.lon);
  const r = PropiedadEntradaSchema.safeParse({
    titulo: b.titulo.trim(),
    operacion: b.operacion,
    tipo: b.tipo,
    estado: b.estado,
    localidad: b.localidad.trim(),
    barrio: opcional(b.barrio),
    direccion: opcional(b.direccion),
    precio: b.consultar ? null : { monto: numero(b.monto), moneda: b.moneda },
    superficie_terreno_m2: numero(b.sup_terreno),
    superficie_cubierta_m2: numero(b.sup_cubierta),
    dormitorios: numero(b.dormitorios),
    banos: numero(b.banos),
    cochera: b.cochera,
    servicios: b.servicios,
    descripcion: b.descripcion.trim(),
    fotos: b.fotos.map((f) => ({ url: f.url, alt: f.alt.trim() })),
    ubicacion: lat === undefined && lon === undefined ? null : { lat, lon },
    destacada: b.destacada,
  });
  if (r.success) return { ok: true, datos: r.data };
  const errores: ErroresFormulario = {};
  for (const issue of r.error.issues) {
    const clave = String(issue.path[0] ?? "");
    const campo = CAMPO_DEL_FORMULARIO[clave] ?? (clave as keyof Borrador);
    errores[campo] ??= MENSAJES[campo] ?? "Revisá este dato.";
  }
  return { ok: false, errores };
}

const MENSAJES: ErroresFormulario = {
  titulo: "Escribí un título de 3 a 140 caracteres.",
  localidad: "Indicá la localidad.",
  monto: "Indicá un precio mayor a cero o marcá “Consultar”.",
  sup_terreno: "Tiene que ser un número mayor a cero.",
  sup_cubierta: "Tiene que ser un número mayor a cero.",
  dormitorios: "Tiene que ser un número entero.",
  banos: "Tiene que ser un número entero.",
  lat: "Completá latitud y longitud (por ejemplo -33.0103 y -58.5176), o dejá las dos vacías.",
  descripcion: "La descripción es muy larga.",
  fotos: "Revisá las fotos (hasta 60).",
};
