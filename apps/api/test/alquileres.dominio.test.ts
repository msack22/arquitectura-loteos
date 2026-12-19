import type { Contrato, DatosContrato } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import {
  calcularTramos,
  detalleDelContrato,
  estadoDelContrato,
  type ValoresIndice,
} from "../src/modulos/alquileres/dominio/alquileres.ts";

const valores =
  (tabla: Record<string, number>): ValoresIndice =>
  (serie, periodo) =>
    tabla[`${serie}|${periodo}`];

const base: DatosContrato = {
  propiedad_id: null,
  inmueble: "Calle Falsa 123, depto 2",
  locador: { nombre: "Locador de prueba", telefono: null, email: null },
  locatario: { nombre: "Inquilina de prueba", telefono: "000 0000-0000", email: null },
  garante: null,
  inicio_el: "2026-01-01",
  fin_el: "2028-12-31",
  moneda: "ARS",
  monto_inicial: 100_000,
  dia_de_pago: 10,
  regimen: "dnu_70_2023",
  ajuste: { indice: "IPC", frecuencia_meses: 3, atraso_meses: 2 },
  notas: null,
};

const contrato = (datos: Partial<DatosContrato> = {}, rescision: Contrato["rescision"] = null): Contrato => ({
  id: 1,
  revision: 1,
  datos: { ...base, ...datos },
  rescision,
  creado_por: "Persona",
  creado_el: "2025-12-20T12:00:00.000Z",
});

describe("tramos de un contrato", () => {
  it("IPC trimestral con 2 meses de atraso: el ajuste de abril usa de noviembre a febrero", () => {
    const t = calcularTramos(base, base.fin_el, valores({ "IPC|2025-11": 100, "IPC|2026-02": 106 }));
    expect(t[0]).toMatchObject({ numero: 0, desde: "2026-01-01", hasta: "2026-03-31", monto: 100_000 });
    expect(t[1]).toMatchObject({
      numero: 1,
      desde: "2026-04-01",
      hasta: "2026-06-30",
      monto: 106_000,
      indices: { desde: { periodo: "2025-11", valor: 100 }, hasta: { periodo: "2026-02", valor: 106 } },
      falta: null,
    });
    expect(t[1]!.coeficiente).toBeCloseTo(1.06);
    // Falta mayo: ese tramo y los siguientes quedan sin monto.
    expect(t[2]).toMatchObject({
      desde: "2026-07-01",
      monto: null,
      falta: { serie: "IPC", periodo: "2026-05" },
    });
    expect(t[3]!.monto).toBeNull();
    expect(t).toHaveLength(12);
    expect(t.at(-1)).toMatchObject({ desde: "2028-10-01", hasta: "2028-12-31" });
  });

  it("Ley 27.551: anual por ICL, valor del mes del inicio y del ajuste", () => {
    const d: DatosContrato = {
      ...base,
      inicio_el: "2024-03-01",
      fin_el: "2027-02-28",
      monto_inicial: 500_000,
      regimen: "ley_27551",
      ajuste: { indice: "ICL", frecuencia_meses: 12, atraso_meses: 0 },
    };
    const t = calcularTramos(
      d,
      d.fin_el,
      valores({ "ICL|2024-03": 20, "ICL|2025-03": 30, "ICL|2026-03": 36 }),
    );
    expect(t.map((x) => x.monto)).toEqual([500_000, 750_000, 900_000]);
    expect(t.map((x) => x.hasta)).toEqual(["2025-02-28", "2026-02-28", "2027-02-28"]);
  });

  it("porcentaje fijo: se acumula y se redondea al peso", () => {
    const d: DatosContrato = {
      ...base,
      monto_inicial: 100_001,
      fin_el: "2027-06-30",
      ajuste: { indice: "fijo", frecuencia_meses: 6, porcentaje: 10 },
    };
    expect(calcularTramos(d, d.fin_el, valores({})).map((x) => x.monto)).toEqual([100_001, 110_001, 121_001]);
  });

  it("sin ajuste: un solo tramo", () => {
    const d: DatosContrato = { ...base, moneda: "USD", monto_inicial: 600, ajuste: { indice: "ninguno" } };
    expect(calcularTramos(d, d.fin_el, valores({}))).toEqual([
      expect.objectContaining({ numero: 0, desde: "2026-01-01", hasta: "2028-12-31", monto: 600 }),
    ]);
  });

  it("un contrato que empieza el 31 ajusta el último día de los meses cortos", () => {
    const d: DatosContrato = {
      ...base,
      inicio_el: "2026-01-31",
      fin_el: "2026-12-30",
      ajuste: { indice: "fijo", frecuencia_meses: 1, porcentaje: 1 },
    };
    const t = calcularTramos(d, d.fin_el, valores({}));
    expect(t.slice(0, 3).map((x) => [x.desde, x.hasta])).toEqual([
      ["2026-01-31", "2026-02-27"],
      ["2026-02-28", "2026-03-30"],
      ["2026-03-31", "2026-04-29"],
    ]);
  });
});

describe("meses, avisos y estado", () => {
  const ipc = valores({ "IPC|2025-11": 100, "IPC|2026-02": 106 });
  const cobro = (periodo: string) => ({
    id: 1,
    contrato_id: 1,
    periodo,
    fecha: `${periodo}-05`,
    monto: 100_000,
    medio: "transferencia" as const,
    nota: null,
    registrado_por: "Persona",
    registrado_el: "2026-01-05T12:00:00.000Z",
  });

  it("cada mes vence el día de pago y sabe si se cobró", () => {
    const d = detalleDelContrato(contrato(), [cobro("2026-01"), cobro("2026-02")], ipc, "2026-04-15");
    expect(d.meses.slice(0, 7).map((m) => [m.periodo, m.vence_el, m.monto, m.estado])).toEqual([
      ["2026-01", "2026-01-10", 100_000, "cobrado"],
      ["2026-02", "2026-02-10", 100_000, "cobrado"],
      ["2026-03", "2026-03-10", 100_000, "atrasado"],
      ["2026-04", "2026-04-10", 106_000, "atrasado"],
      ["2026-05", "2026-05-10", 106_000, "a_vencer"],
      ["2026-06", "2026-06-10", 106_000, "a_vencer"],
      ["2026-07", "2026-07-10", null, "sin_monto"],
    ]);
    expect(d.meses).toHaveLength(36);
    expect(d).toMatchObject({
      estado: "vigente",
      monto_actual: 106_000,
      proximo_ajuste: { desde: "2026-07-01" },
    });
  });

  it("avisa el ajuste que viene con el monto nuevo y el WhatsApp para el inquilino", () => {
    const d = detalleDelContrato(contrato(), [cobro("2026-01"), cobro("2026-02")], ipc, "2026-03-05");
    const ajuste = d.avisos.find((a) => a.tipo === "ajuste");
    expect(ajuste).toMatchObject({ fecha: "2026-04-01", contrato_id: 1 });
    expect(ajuste!.mensaje).toContain("pasa de $");
    expect(ajuste!.mensaje).toContain("+6 %");
    expect(ajuste!.whatsapp).toMatch(/^https:\/\/wa\.me\/00000000000\?text=/);
    expect(decodeURIComponent(ajuste!.whatsapp!)).toContain("Desde el 01/04/2026");
    // Ningún cobro atrasado todavía (marzo vence el 10).
    expect(d.avisos.map((a) => a.tipo)).toEqual(["ajuste"]);
  });

  it("avisa qué índice falta cargar, los cobros atrasados y el fin del contrato", () => {
    const c = contrato({ fin_el: "2026-08-31" });
    const d = detalleDelContrato(c, [], ipc, "2026-06-15");
    expect(d.avisos.map((a) => [a.tipo, a.fecha])).toEqual([
      ["falta_indice", "2026-07-01"],
      ["cobro_atrasado", "2026-01-10"],
      ["vencimiento", "2026-08-31"],
    ]);
    expect(d.avisos[0]!.mensaje).toBe(
      "Falta cargar el IPC de mayo de 2026 para calcular el ajuste del 01/07/2026.",
    );
    expect(d.avisos[1]!.mensaje).toContain("Hay 6 meses sin cobro registrado");
  });

  it("rescindido: corta los meses y no avisa nada", () => {
    const c = contrato({}, { fecha: "2026-05-01", motivo: "Se mudó", por: "Persona" });
    const d = detalleDelContrato(c, [], ipc, "2026-06-15");
    expect(d.estado).toBe("rescindido");
    expect(d.meses.map((m) => m.periodo)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04"]);
    expect(d.avisos).toEqual([]);
    expect(d.proximo_ajuste).toBeNull();
  });

  it("estado según la fecha", () => {
    expect(estadoDelContrato(contrato(), "2025-12-31")).toBe("por_empezar");
    expect(estadoDelContrato(contrato(), "2026-01-01")).toBe("vigente");
    expect(estadoDelContrato(contrato(), "2029-01-01")).toBe("terminado");
    const futura = { fecha: "2026-09-01", motivo: "Acuerdo", por: "Persona" };
    expect(estadoDelContrato(contrato({}, futura), "2026-08-31")).toBe("vigente");
  });
});
