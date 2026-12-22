import { describe, expect, it } from "vitest";
import { contarPorEstado, LoteoGeoJSONSchema, type Lote } from "./lotes.ts";
import { linkWhatsApp, mensajeConsultaLote, normalizarNumeroWhatsApp } from "./whatsapp.ts";

const props = (id: string, estado: Lote["estado"]): Lote => ({
  id,
  manzana: "1",
  lote: 1,
  superficie_m2: 800,
  precio_usd: 20000,
  estado,
});
const cuadrado = [
  [
    [-58.5, -33],
    [-58.4998, -33],
    [-58.4998, -33.0004],
    [-58.5, -33.0004],
    [-58.5, -33],
  ],
];
const coleccion = (features: unknown[]) => ({
  type: "FeatureCollection",
  loteo: { nombre: "Loteo de ejemplo", localidad: "Gualeguaychú" },
  features,
});
const feature = (id: string, coordinates: unknown = cuadrado) => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates },
  properties: props(id, "disponible"),
});

describe("LoteoGeoJSONSchema", () => {
  it("acepta un loteo válido y completa la altura de referencia", () => {
    const r = LoteoGeoJSONSchema.parse(coleccion([feature("M1-L01")]));
    expect(r.loteo.altura_referencia_m).toBe(30);
  });

  it("acepta calles con nombre opcional y rechaza líneas de un solo punto o coordenadas fuera de rango", () => {
    const conCalles = (calles: unknown[]) => ({
      ...coleccion([feature("M1-L01")]),
      loteo: { nombre: "Loteo", localidad: "Gualeguaychú", calles, credito_calles: "Calles © OSM" },
    });
    const r = LoteoGeoJSONSchema.parse(
      conCalles([
        {
          nombre: "San Blas",
          puntos: [
            [-58.57, -33.01],
            [-58.56, -33.01],
          ],
        },
        {
          puntos: [
            [0, 0],
            [1, 1],
          ],
        },
      ]),
    );
    expect(r.loteo.calles.map((c) => c.tipo)).toEqual(["comun", "comun"]);
    expect(r.loteo.credito_calles).toBe("Calles © OSM");
    expect(LoteoGeoJSONSchema.parse(coleccion([feature("M1-L01")])).loteo.calles).toEqual([]);
    expect(LoteoGeoJSONSchema.safeParse(conCalles([{ puntos: [[-58.57, -33.01]] }])).success).toBe(false);
    expect(
      LoteoGeoJSONSchema.safeParse(
        conCalles([
          {
            puntos: [
              [-58.57, -95],
              [0, 0],
            ],
          },
        ]),
      ).success,
    ).toBe(false);
  });

  it("acepta fotos 360 del sitio o https y rechaza otras direcciones", () => {
    const conFoto = (url: string) => ({
      ...coleccion([feature("M1-L01")]),
      loteo: {
        nombre: "Loteo",
        localidad: "Gualeguaychú",
        panoramas: [{ id: "entrada", titulo: "Entrada", url, lat: -33, lon: -58.5 }],
      },
    });
    expect(LoteoGeoJSONSchema.parse(coleccion([feature("M1-L01")])).loteo.panoramas).toEqual([]);
    expect(LoteoGeoJSONSchema.safeParse(conFoto("/panoramas/entrada.jpg")).success).toBe(true);
    expect(LoteoGeoJSONSchema.safeParse(conFoto("https://fotos.example/entrada.jpg")).success).toBe(true);
    for (const mala of [
      "//otro.example/x.jpg",
      "http://x.example/a.jpg",
      "javascript:alert(1)",
      "data:image/png,x",
      "/a b.jpg",
    ])
      expect(LoteoGeoJSONSchema.safeParse(conFoto(mala)).success, mala).toBe(false);
  });

  it("rechaza anillos abiertos", () => {
    const abierto = [cuadrado[0]!.slice(0, 4).concat([[-58.6, -33.1]])];
    expect(LoteoGeoJSONSchema.safeParse(coleccion([feature("M1-L01", abierto)])).success).toBe(false);
  });

  it("rechaza ids repetidos", () => {
    expect(LoteoGeoJSONSchema.safeParse(coleccion([feature("A"), feature("A")])).success).toBe(false);
  });
});

describe("contarPorEstado", () => {
  it("cuenta cada estado, incluidos los que no aparecen", () => {
    const lotes = [props("a", "disponible"), props("b", "vendido"), props("c", "disponible")];
    expect(contarPorEstado(lotes)).toEqual({ disponible: 2, reservado: 0, vendido: 1 });
  });
});

describe("WhatsApp", () => {
  it("normaliza números con espacios, guiones y +", () => {
    expect(normalizarNumeroWhatsApp("+54 9 0000-00-0000")).toBe("5490000000000");
    expect(normalizarNumeroWhatsApp("123")).toBeNull();
    expect(normalizarNumeroWhatsApp("54abc")).toBeNull();
  });

  it("arma el link con el id del lote en el mensaje", () => {
    const mensaje = mensajeConsultaLote({ id: "M1-L05", manzana: "1", lote: 5 }, "Loteo de ejemplo");
    const link = linkWhatsApp("5490000000000", mensaje);
    expect(link).toMatch(/^https:\/\/wa\.me\/5490000000000\?text=/);
    expect(decodeURIComponent(link!.split("text=")[1]!)).toContain("M1-L05");
  });

  it("no arma link si el número no es válido", () => {
    expect(linkWhatsApp("", "hola")).toBeNull();
  });
});
