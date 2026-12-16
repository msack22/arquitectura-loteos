import { describe, expect, it } from "vitest";
import { LoteSchema } from "./lotes.ts";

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
