import { describe, expect, it } from "vitest";
import {
  ActualizacionSchema,
  ContenidoVersionSchema,
  convertir,
  PeriodoSchema,
  textoDinero,
  textoImporte,
} from "./index.ts";

describe("importes", () => {
  it("sin decimales si es entero; si no, siempre dos", () => {
    expect(textoImporte(4_507_421.8)).toBe("4.507.421,80");
    expect(textoImporte(1500)).toBe("1.500");
    expect(textoImporte(1500.001)).toBe("1.500");
    expect(textoDinero({ monto: 250_000.5, moneda: "ARS" })).toBe("$ 250.000,50");
    expect(textoDinero({ monto: 1200, moneda: "USD" })).toBe("US$ 1.200");
  });

  it("convierte con el tipo de cambio en las dos direcciones", () => {
    const tc = { fecha: "2026-12-01", ars_por_usd: 1000 };
    expect(convertir(2.5, "USD", tc)).toEqual({ monto: 2500, moneda: "ARS" });
    expect(convertir(3327.5, "ARS", tc)).toEqual({ monto: 3.33, moneda: "USD" });
  });
});

describe("esquemas de presupuesto", () => {
  const contenido = {
    moneda: "ARS",
    fecha: "2026-12-01",
    tipo_cambio: null,
    gastos_generales_pct: 10,
    iva_pct: 21,
    notas: "  ",
    rubros: [
      {
        nombre: "Mampostería",
        items: [
          { descripcion: "Muro", unidad: "m2", cantidad: 1, precio_materiales: 1, precio_mano_obra: 0 },
        ],
      },
    ],
  };

  it("acepta un borrador válido y guarda las notas vacías como null", () => {
    expect(ContenidoVersionSchema.parse(contenido).notas).toBeNull();
  });

  it("rechaza campos de más, porcentajes fuera de rango, unidades y referencias raras", () => {
    expect(ContenidoVersionSchema.safeParse({ ...contenido, total: 1 }).success).toBe(false);
    expect(ContenidoVersionSchema.safeParse({ ...contenido, iva_pct: 101 }).success).toBe(false);
    const item = contenido.rubros[0]!.items[0]!;
    for (const malo of [{ unidad: "litros" }, { ref: "<script>" }, { cantidad: -1 }]) {
      const r = ContenidoVersionSchema.safeParse({
        ...contenido,
        rubros: [{ nombre: "X", items: [{ ...item, ...malo }] }],
      });
      expect(r.success).toBe(false);
    }
  });

  it("meses AAAA-MM y actualizaciones válidas", () => {
    expect(PeriodoSchema.safeParse("2026-11").success).toBe(true);
    expect(PeriodoSchema.safeParse("2026-13").success).toBe(false);
    expect(PeriodoSchema.safeParse("2026-1").success).toBe(false);
    expect(ActualizacionSchema.safeParse({ tipo: "porcentaje", porcentaje: -100 }).success).toBe(false);
    expect(
      ActualizacionSchema.safeParse({ tipo: "indice", serie: "IPC", desde: "2026-10", hasta: "2026-11" })
        .success,
    ).toBe(false);
  });
});
