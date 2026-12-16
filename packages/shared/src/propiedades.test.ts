import { describe, expect, it } from "vitest";
import {
  cantidadDeFiltros,
  filtrarPropiedades,
  filtrosAParametros,
  idDeRuta,
  opcionesDeFiltro,
  paginar,
  parsearFiltros,
  PropiedadSchema,
  rutaPropiedad,
  similares,
  type Propiedad,
} from "./propiedades.ts";

const base = {
  slug: "casa-de-ejemplo",
  titulo: "Casa de ejemplo",
  operacion: "venta",
  tipo: "casa",
  estado: "disponible",
  localidad: "Gualeguaychú",
  descripcion: "Casa con parque.",
  ubicacion: null,
} as const;
const p = (id: number, extra: Partial<Propiedad> = {}): Propiedad =>
  PropiedadSchema.parse({ ...base, id, precio: { monto: id * 1000, moneda: "USD" }, ...extra });

const lista = [
  p(1, { barrio: "Centro", dormitorios: 2, superficie_cubierta_m2: 90 }),
  p(2, { barrio: "Pueblo Nuevo", dormitorios: 3, cochera: true, superficie_terreno_m2: 400 }),
  p(3, { tipo: "terreno", barrio: "centro ", superficie_terreno_m2: 600, precio: null }),
  p(4, { operacion: "alquiler", tipo: "departamento", precio: { monto: 500000, moneda: "ARS" } }),
  p(5, {
    localidad: "Pueblo Belgrano",
    titulo: "Casa moderna con pileta",
    precio: { monto: 9000, moneda: "ARS" },
  }),
];
const filtros = (q: string) => parsearFiltros(new URLSearchParams(q));
const ids = (l: Propiedad[]) => l.map((x) => x.id);

describe("PropiedadSchema", () => {
  it("rechaza fotos con URLs peligrosas", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x", "//otro.com/a.jpg", "http://x.com/a.jpg"])
      expect(
        PropiedadSchema.safeParse({ ...base, id: 1, precio: null, fotos: [{ url, alt: "" }] }).success,
      ).toBe(false);
    expect(
      PropiedadSchema.safeParse({ ...base, id: 1, precio: null, fotos: [{ url: "/marca/a.jpg", alt: "" }] })
        .success,
    ).toBe(true);
  });
});

describe("rutas", () => {
  it("arma y lee las URLs con el formato del sitio actual", () => {
    expect(rutaPropiedad({ id: 639, slug: "casa-moderna" })).toBe("/propiedad/639-casa-moderna");
    expect(idDeRuta("639-casa-moderna-en-venta-en-pueblo-belgrano")).toBe(639);
    expect(idDeRuta("639")).toBe(639);
    expect(idDeRuta("casa-639")).toBeNull();
    expect(idDeRuta(undefined)).toBeNull();
  });
});

describe("filtros en la URL", () => {
  it("ignora valores inválidos y completa los valores por defecto", () => {
    const f = filtros("tipo=castillo&dormitorios=99&orden=x&pagina=-3&q=%20%20&localidad=Centro");
    expect(f).toMatchObject({
      tipo: undefined,
      dormitorios: undefined,
      orden: "recientes",
      pagina: 1,
      q: undefined,
      localidad: "Centro",
    });
  });

  it("ida y vuelta sin perder datos, omitiendo los valores por defecto", () => {
    const f = filtros("tipo=casa&precio_max=150000&moneda=USD&orden=precio_asc");
    expect(filtrosAParametros(f).toString()).toBe("tipo=casa&precio_max=150000&moneda=USD&orden=precio_asc");
    expect(cantidadDeFiltros(f)).toBe(3);
  });
});

describe("filtrarPropiedades", () => {
  it("separa por operación y ordena por más recientes", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("")))).toEqual([5, 3, 2, 1]);
    expect(ids(filtrarPropiedades(lista, "alquiler", filtros("")))).toEqual([4]);
  });

  it("compara barrio sin importar mayúsculas, tildes ni espacios", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("barrio=CENTRO")))).toEqual([3, 1]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("localidad=gualeguaychu")))).toEqual([3, 2, 1]);
  });

  it("busca todas las palabras en título, barrio y descripción", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("q=moderna pileta")))).toEqual([5]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("q=moderna galpon")))).toEqual([]);
  });

  it("filtra dormitorios mínimos, cochera y superficie", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("dormitorios=3")))).toEqual([2]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("cochera=no")))).toEqual([5, 3, 1]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("sup_min=300")))).toEqual([3, 2]);
  });

  it("el filtro de precio y moneda deja afuera las que dicen Consultar", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("precio_max=4000")))).toEqual([2, 1]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("moneda=ARS")))).toEqual([5]);
  });

  it("ordena por precio con las que no tienen precio al final", () => {
    expect(ids(filtrarPropiedades(lista, "venta", filtros("orden=precio_asc")))).toEqual([1, 2, 5, 3]);
    expect(ids(filtrarPropiedades(lista, "venta", filtros("orden=precio_desc")))).toEqual([5, 2, 1, 3]);
  });
});

describe("utilidades del listado", () => {
  it("pagina y corrige páginas fuera de rango", () => {
    const r = paginar([1, 2, 3, 4, 5], 9, 2);
    expect(r).toEqual({ items: [5], pagina: 3, paginas: 3 });
    expect(paginar([], 1).paginas).toBe(1);
  });

  it("arma las opciones sin repetidos", () => {
    const o = opcionesDeFiltro(lista);
    expect(o.barrios).toEqual(["Centro", "Pueblo Nuevo"]);
    expect(o.localidades).toEqual(["Gualeguaychú", "Pueblo Belgrano"]);
    expect(o.tipos).toEqual(["casa", "departamento", "terreno"]);
  });

  it("sugiere similares de la misma operación, primero del mismo tipo", () => {
    expect(ids(similares(lista, lista[0]!))).toEqual([5, 2, 3]);
  });
});

describe("slugificar", () => {
  it("arma el slug del título sin tildes ni signos", async () => {
    const { slugificar } = await import("./propiedades.ts");
    expect(slugificar("Casa en Barrio Norte, 3 dormitorios")).toBe("casa-en-barrio-norte-3-dormitorios");
    expect(slugificar("Dúplex ¡a estrenar!")).toBe("duplex-a-estrenar");
    expect(slugificar("¿?")).toBe("propiedad");
  });
});

describe("consultas", () => {
  it("no acepta datos personales ni consultas incompletas", async () => {
    const { NuevaConsultaSchema } = await import("./consultas.ts");
    expect(NuevaConsultaSchema.safeParse({ origen: "ficha", propiedad_id: 3 }).success).toBe(true);
    expect(NuevaConsultaSchema.safeParse({ origen: "general", telefono: "1" }).success).toBe(false);
    expect(NuevaConsultaSchema.safeParse({ origen: "lote", propiedad_id: 1 }).success).toBe(false);
    expect(NuevaConsultaSchema.safeParse({ origen: "ficha" }).success).toBe(false);
  });
});
