import { describe, expect, it } from "vitest";
import { DatosLoteoSchema, LoteSchema, PresentacionLoteoSchema } from "./lotes.ts";

describe("LoteSchema", () => {
  const valido = {
    id: "A-1",
    manzana: "A",
    lote: 1,
    superficie_m2: 800,
    precio_usd: 18500,
    estado: "disponible",
  };

  it("acepta un lote válido", () => {
    expect(LoteSchema.parse(valido)).toEqual(valido);
  });

  it("rechaza un estado desconocido", () => {
    expect(LoteSchema.safeParse({ ...valido, estado: "regalado" }).success).toBe(false);
  });

  it("rechaza superficies no positivas", () => {
    expect(LoteSchema.safeParse({ ...valido, superficie_m2: 0 }).success).toBe(false);
  });
});

describe("presentación del loteo", () => {
  const video = "/api/archivos/videos/6f1b0f5e-9a7e-4c43-9a59-2a8b8f0f6c11.mp4";
  it("pide un video subido para los modos con video y nada de otros sitios", () => {
    expect(PresentacionLoteoSchema.safeParse({ modo: "mapa", video: null }).success).toBe(true);
    expect(PresentacionLoteoSchema.safeParse({ modo: "video", video }).success).toBe(true);
    expect(PresentacionLoteoSchema.safeParse({ modo: "video_y_mapa", video: null }).success).toBe(false);
    for (const malo of ["https://otro.sitio/v.mp4", "/api/archivos/videos/../x.mp4", "javascript:alert(1)"]) {
      expect(PresentacionLoteoSchema.safeParse({ modo: "video", video: malo }).success).toBe(false);
    }
  });
  it("un loteo sin presentación arranca con el mapa", () => {
    const datos = DatosLoteoSchema.parse({ nombre: "L", localidad: "G" });
    expect(datos.presentacion).toEqual({ modo: "mapa", video: null });
  });
});
