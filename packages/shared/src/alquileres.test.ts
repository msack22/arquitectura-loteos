import { describe, expect, it } from "vitest";
import { DatosContratoSchema, mensajeAjusteAlquiler, sumarMeses, sumarMesesAPeriodo } from "./alquileres.ts";
import { seriesQueCarga } from "./presupuestos.ts";

describe("fechas por mes", () => {
  it("suma meses y respeta el último día de los meses cortos", () => {
    expect(sumarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(sumarMeses("2024-01-31", 1)).toBe("2024-02-29");
    expect(sumarMeses("2026-12-15", 1)).toBe("2027-01-15");
    expect(sumarMeses("2026-03-31", -1)).toBe("2026-02-28");
    expect(sumarMeses("2026-01-01", 36)).toBe("2029-01-01");
  });

  it("resta meses a un período", () => {
    expect(sumarMesesAPeriodo("2026-01", -2)).toBe("2025-11");
    expect(sumarMesesAPeriodo("2026-12", 1)).toBe("2027-01");
  });
});

describe("datos del contrato", () => {
  const datos = {
    propiedad_id: null,
    inmueble: "Calle Falsa 123",
    locador: { nombre: "Locador", telefono: " ", email: "" },
    locatario: { nombre: "Locataria", telefono: "000 0000-0000", email: "LOCATARIA@Ejemplo.test" },
    garante: null,
    inicio_el: "2026-01-01",
    fin_el: "2028-12-31",
    moneda: "ARS",
    monto_inicial: 100000,
    dia_de_pago: 10,
    regimen: "ley_27551",
    ajuste: { indice: "ICL", frecuencia_meses: 12, atraso_meses: 0 },
    notas: "",
  };

  it("normaliza los vacíos y el email", () => {
    const d = DatosContratoSchema.parse(datos);
    expect(d.locador).toEqual({ nombre: "Locador", telefono: null, email: null });
    expect(d.locatario.email).toBe("locataria@ejemplo.test");
    expect(d.notas).toBeNull();
  });

  it("la Ley 27.551 exige ICL anual; el DNU deja elegir", () => {
    const trimestral = { ...datos, ajuste: { indice: "ICL", frecuencia_meses: 3, atraso_meses: 0 } };
    expect(DatosContratoSchema.safeParse(trimestral).success).toBe(false);
    expect(DatosContratoSchema.safeParse({ ...trimestral, regimen: "dnu_70_2023" }).success).toBe(true);
  });

  it("rechaza día de pago 31, porcentaje en ICL y teléfonos con letras", () => {
    expect(DatosContratoSchema.safeParse({ ...datos, dia_de_pago: 31 }).success).toBe(false);
    const conPorcentaje = { ...datos, ajuste: { ...datos.ajuste, porcentaje: 5 } };
    expect(DatosContratoSchema.safeParse(conPorcentaje).success).toBe(false);
    const telefono = { ...datos, locatario: { ...datos.locatario, telefono: "llamar" } };
    expect(DatosContratoSchema.safeParse(telefono).success).toBe(false);
  });
});

it("mensaje para el inquilino", () => {
  expect(
    mensajeAjusteAlquiler({
      nombre: "Ana",
      inmueble: "Calle Falsa 123",
      desde: "2027-01-01",
      monto: "$ 120.000",
      indice: "IPC",
    }),
  ).toBe(
    "Hola Ana, te escribimos de Asociados. Desde el 01/01/2027 el alquiler de Calle Falsa 123 pasa a $ 120.000 " +
      "(ajuste por IPC). Cualquier duda, escribinos.",
  );
});

it("cada rol carga sus series", () => {
  expect(seriesQueCarga("ventas")).toEqual(["IPC", "ICL"]);
  expect(seriesQueCarga("arquitectura")).toEqual(["ICC", "CAC"]);
  expect(seriesQueCarga("admin")).toEqual(["ICC", "CAC", "IPC", "ICL"]);
  expect(seriesQueCarga("cliente")).toEqual([]);
});
