import { z } from "zod";

// Mismas categorías que el sitio actual (aasociados.com.ar).
export const OPERACIONES = ["venta", "alquiler", "loteo"] as const;
export const TIPOS_PROPIEDAD = [
  "casa",
  "departamento",
  "duplex",
  "terreno",
  "campo",
  "chacra",
  "casa_quinta",
  "local",
  "galpon",
  "turistico",
] as const;
export const ESTADOS_PROPIEDAD = ["disponible", "reservado", "vendido", "alquilado"] as const;
export const SERVICIOS = [
  "agua",
  "luz",
  "gas",
  "cloacas",
  "internet",
  "asfalto",
  "ripio",
  "patio",
  "pileta",
  "quincho",
] as const;
export const MONEDAS = ["USD", "ARS"] as const;

export const OperacionSchema = z.enum(OPERACIONES);
export const TipoPropiedadSchema = z.enum(TIPOS_PROPIEDAD);
export const EstadoPropiedadSchema = z.enum(ESTADOS_PROPIEDAD);
export const ServicioSchema = z.enum(SERVICIOS);
export const MonedaSchema = z.enum(MONEDAS);

export type Operacion = z.infer<typeof OperacionSchema>;
export type TipoPropiedad = z.infer<typeof TipoPropiedadSchema>;
export type EstadoPropiedad = z.infer<typeof EstadoPropiedadSchema>;
export type Servicio = z.infer<typeof ServicioSchema>;
export type Moneda = z.infer<typeof MonedaSchema>;

export const ETIQUETA_OPERACION: Record<Operacion, string> = {
  venta: "Venta",
  alquiler: "Alquiler",
  loteo: "Loteo",
};
export const ETIQUETA_TIPO: Record<TipoPropiedad, string> = {
  casa: "Casa",
  departamento: "Departamento",
  duplex: "Dúplex",
  terreno: "Terreno",
  campo: "Campo",
  chacra: "Chacra",
  casa_quinta: "Casa quinta",
  local: "Local",
  galpon: "Galpón",
  turistico: "Turístico",
};
export const ETIQUETA_ESTADO_PROPIEDAD: Record<EstadoPropiedad, string> = {
  disponible: "Disponible",
  reservado: "Reservado",
  vendido: "Vendido",
  alquilado: "Alquilado",
};
export const ETIQUETA_SERVICIO: Record<Servicio, string> = {
  agua: "Agua",
  luz: "Luz",
  gas: "Gas",
  cloacas: "Cloacas",
  internet: "Internet",
  asfalto: "Asfalto",
  ripio: "Ripio",
  patio: "Patio",
  pileta: "Pileta",
  quincho: "Quincho",
};

/** Solo rutas del mismo sitio o https: nunca `javascript:` ni `data:`. */
const UrlSeguraSchema = z
  .string()
  .max(500)
  .refine((u) => /^\/(?!\/)/.test(u) || /^https:\/\//.test(u), "URL no permitida");

const M2 = z.number().positive().max(10_000_000);

export const PropiedadSchema = z.object({
  id: z.number().int().positive(),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  titulo: z.string().min(3).max(140),
  operacion: OperacionSchema,
  tipo: TipoPropiedadSchema,
  estado: EstadoPropiedadSchema,
  localidad: z.string().min(1).max(80),
  barrio: z.string().max(80).optional(),
  direccion: z.string().max(120).optional(),
  /** null: "Consultar". */
  precio: z.object({ monto: z.number().positive(), moneda: MonedaSchema }).nullable(),
  superficie_terreno_m2: M2.optional(),
  superficie_cubierta_m2: M2.optional(),
  dormitorios: z.number().int().min(0).max(30).optional(),
  banos: z.number().int().min(0).max(30).optional(),
  cochera: z.boolean().default(false),
  servicios: z.array(ServicioSchema).max(SERVICIOS.length).default([]),
  /** Texto plano; los párrafos se separan con una línea en blanco. Nunca se interpreta como HTML. */
  descripcion: z.string().max(8000),
  fotos: z
    .array(z.object({ url: UrlSeguraSchema, alt: z.string().max(200) }))
    .max(60)
    .default([]),
  ubicacion: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).nullable(),
  destacada: z.boolean().default(false),
});
export type Propiedad = z.infer<typeof PropiedadSchema>;
export const ListaPropiedadesSchema = z.array(PropiedadSchema).max(5000);

/** Lo que se carga en el panel: el id y el slug los pone el servidor. */
export const PropiedadEntradaSchema = PropiedadSchema.omit({ id: true, slug: true });
export type PropiedadEntrada = z.infer<typeof PropiedadEntradaSchema>;

/** "Casa en Barrio Norte, 3 dormitorios" → "casa-en-barrio-norte-3-dormitorios". */
export function slugificar(texto: string): string {
  const slug = normalizar(texto)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return slug || "propiedad";
}

export const rutaPropiedad = (p: Pick<Propiedad, "id" | "slug">) => `/propiedad/${p.id}-${p.slug}`;

/** "639-casa-moderna" → 639. Acepta las URLs del sitio actual. */
export function idDeRuta(parametro: string | undefined): number | null {
  const id = Number(/^(\d{1,9})(?:-|$)/.exec(parametro ?? "")?.[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// ---------------------------------------------------------------------------
// Filtros (se guardan en la URL del listado)

const texto = z.string().trim().min(1).max(80).optional().catch(undefined);
const numero = z.coerce.number().int().min(0).max(1_000_000_000).optional().catch(undefined);

export const ORDENES = ["recientes", "precio_asc", "precio_desc"] as const;

export const FiltrosSchema = z.object({
  q: texto,
  tipo: TipoPropiedadSchema.optional().catch(undefined),
  localidad: texto,
  barrio: texto,
  dormitorios: z.coerce.number().int().min(1).max(7).optional().catch(undefined),
  sup_min: numero,
  sup_max: numero,
  cochera: z.enum(["si", "no"]).optional().catch(undefined),
  precio_min: numero,
  precio_max: numero,
  moneda: MonedaSchema.optional().catch(undefined),
  orden: z.enum(ORDENES).catch("recientes"),
  pagina: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type Filtros = z.infer<typeof FiltrosSchema>;
export type ClaveFiltro = keyof Filtros;

/** Lee los filtros de la URL. Lo inválido se ignora en vez de romper la página. */
export function parsearFiltros(parametros: URLSearchParams): Filtros {
  const crudo: Record<string, string> = {};
  for (const clave of Object.keys(FiltrosSchema.shape)) {
    const valor = parametros.get(clave);
    if (valor !== null && valor !== "") crudo[clave] = valor;
  }
  return FiltrosSchema.parse(crudo);
}

/** Inverso de parsearFiltros: omite valores por defecto para que la URL quede corta. */
export function filtrosAParametros(
  f: Partial<Record<ClaveFiltro, string | number | undefined>>,
): URLSearchParams {
  const p = new URLSearchParams();
  for (const [clave, valor] of Object.entries(f)) {
    if (valor === undefined || valor === "") continue;
    if (clave === "orden" && valor === "recientes") continue;
    if (clave === "pagina" && valor === 1) continue;
    p.set(clave, String(valor));
  }
  return p;
}

/** Cuántos filtros eligió la persona (sin contar orden ni página). */
export function cantidadDeFiltros(f: Filtros): number {
  return (Object.keys(f) as ClaveFiltro[]).filter(
    (k) => k !== "orden" && k !== "pagina" && f[k] !== undefined,
  ).length;
}

/** Minúsculas y sin tildes, para comparar lo que escribe la persona. */
export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const superficie = (p: Propiedad) => p.superficie_terreno_m2 ?? p.superficie_cubierta_m2;

export function filtrarPropiedades(
  propiedades: readonly Propiedad[],
  operacion: Operacion,
  f: Filtros,
): Propiedad[] {
  const q = f.q ? normalizar(f.q) : null;
  const filtradas = propiedades.filter((p) => {
    if (p.operacion !== operacion) return false;
    if (f.tipo && p.tipo !== f.tipo) return false;
    if (f.localidad && normalizar(p.localidad) !== normalizar(f.localidad)) return false;
    if (f.barrio && normalizar(p.barrio ?? "") !== normalizar(f.barrio)) return false;
    if (f.dormitorios && (p.dormitorios ?? 0) < f.dormitorios) return false;
    if (f.cochera && p.cochera !== (f.cochera === "si")) return false;
    const sup = superficie(p);
    if ((f.sup_min !== undefined || f.sup_max !== undefined) && sup === undefined) return false;
    if (f.sup_min !== undefined && sup! < f.sup_min) return false;
    if (f.sup_max !== undefined && sup! > f.sup_max) return false;
    const filtraPrecio = f.precio_min !== undefined || f.precio_max !== undefined;
    if ((f.moneda || filtraPrecio) && !p.precio) return false;
    if (f.moneda && p.precio?.moneda !== f.moneda) return false;
    if (f.precio_min !== undefined && p.precio!.monto < f.precio_min) return false;
    if (f.precio_max !== undefined && p.precio!.monto > f.precio_max) return false;
    if (q) {
      const donde = normalizar([p.titulo, p.barrio, p.localidad, p.direccion, p.descripcion].join(" "));
      if (!q.split(" ").every((palabra) => donde.includes(palabra))) return false;
    }
    return true;
  });
  return ordenar(filtradas, f.orden);
}

function ordenar(lista: Propiedad[], orden: Filtros["orden"]): Propiedad[] {
  if (orden === "recientes") return lista.sort((a, b) => b.id - a.id);
  const signo = orden === "precio_asc" ? 1 : -1;
  // Las que no tienen precio ("Consultar") van al final en los dos órdenes.
  return lista.sort((a, b) => {
    if (!a.precio || !b.precio) return (a.precio ? 0 : 1) - (b.precio ? 0 : 1);
    return signo * (a.precio.monto - b.precio.monto);
  });
}

export function paginar<T>(lista: readonly T[], pagina: number, porPagina = 12) {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(pagina, paginas);
  return { items: lista.slice((actual - 1) * porPagina, actual * porPagina), pagina: actual, paginas };
}

/** Localidades y barrios que existen en los datos, sin repetidos (el sitio actual los repite). */
export function opcionesDeFiltro(propiedades: readonly Propiedad[]) {
  const unicos = (valores: (string | undefined)[]) => {
    const porClave = new Map<string, string>();
    for (const v of valores) if (v && !porClave.has(normalizar(v))) porClave.set(normalizar(v), v.trim());
    return [...porClave.values()].sort((a, b) => a.localeCompare(b, "es"));
  };
  return {
    localidades: unicos(propiedades.map((p) => p.localidad)),
    barrios: unicos(propiedades.map((p) => p.barrio)),
    tipos: TIPOS_PROPIEDAD.filter((t) => propiedades.some((p) => p.tipo === t)),
  };
}

/** Propiedades parecidas para "Otras propiedades": misma operación, primero el mismo tipo. */
export function similares(propiedades: readonly Propiedad[], base: Propiedad, cantidad = 3): Propiedad[] {
  return propiedades
    .filter((p) => p.id !== base.id && p.operacion === base.operacion)
    .sort((a, b) => Number(b.tipo === base.tipo) - Number(a.tipo === base.tipo) || b.id - a.id)
    .slice(0, cantidad);
}
