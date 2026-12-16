import { calcularPresupuesto } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { ErrorDeDominio } from "../src/compartido/errores.ts";
import { factorDeActualizacion } from "../src/modulos/presupuestos/dominio/actualizaciones.ts";
import { compararVersiones } from "../src/modulos/presupuestos/dominio/comparacion.ts";
import {
  cambiarEstado,
  conReferencias,
  copiarVersion,
  validarActualizacion,
  type VersionGuardada,
} from "../src/modulos/presupuestos/dominio/presupuesto.ts";

const HOY = "2026-12-16";

const version = (cambios: Partial<VersionGuardada> = {}): VersionGuardada => ({
  numero: 1,
  revision: 1,
  estado: "borrador",
  moneda: "ARS",
  fecha: "2026-12-01",
  tipo_cambio: null,
  gastos_generales_pct: 10,
  iva_pct: 21,
  notas: null,
  rubros: [
    {
      ref: "r1",
      nombre: "Mampostería",
      items: [
        {
          ref: "i1",
          descripcion: "Muro",
          unidad: "m2",
          cantidad: 10,
          precio_materiales: 100,
          precio_mano_obra: 50,
        },
        {
          ref: "i2",
          descripcion: "Tabique",
          unidad: "m2",
          cantidad: 5,
          precio_materiales: 60,
          precio_mano_obra: 40,
        },
      ],
    },
    {
      ref: "r2",
      nombre: "Pintura",
      items: [
        {
          ref: "i3",
          descripcion: "Interior",
          unidad: "m2",
          cantidad: 20,
          precio_materiales: 10,
          precio_mano_obra: 15,
        },
      ],
    },
  ],
  origen: null,
  creada_por: "Persona",
  creada_el: "2026-12-01T12:00:00.000Z",
  enviada_el: null,
  respondida_el: null,
  estado_nota: null,
  estado_por: null,
  ...cambios,
});

const codigo = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as ErrorDeDominio).codigo;
  }
  return null;
};

describe("cálculo del presupuesto", () => {
  it("suma ítems, rubros, gastos generales e IVA, con incidencia y equivalente en dólares", () => {
    const { rubros, totales } = calcularPresupuesto({
      ...version(),
      tipo_cambio: { fecha: "2026-12-01", ars_por_usd: 1000 },
    });
    expect(rubros[0]).toMatchObject({ materiales: 1300, mano_obra: 700, total: 2000, incidencia: 80 });
    expect(rubros[0]!.items[0]).toMatchObject({ precio_unitario: 150, subtotal: 1500 });
    expect(rubros[1]).toMatchObject({ total: 500, incidencia: 20 });
    expect(totales).toEqual({
      materiales: 1500,
      mano_obra: 1000,
      costo_directo: 2500,
      gastos_generales: 250,
      subtotal: 2750,
      iva: 577.5,
      total: 3327.5,
      equivalente: { monto: 3.33, moneda: "USD" },
    });
  });

  it("un presupuesto vacío da cero sin dividir por cero", () => {
    const { totales } = calcularPresupuesto({ ...version(), rubros: [] });
    expect(totales.total).toBe(0);
    expect(totales.equivalente).toBeNull();
  });
});

describe("actualización de precios (estrategias)", () => {
  const cargados = new Map([
    ["ICC|2026-10", 102.4],
    ["ICC|2026-11", 104.9],
  ]);
  const indices = { valor: (serie: string, periodo: string) => cargados.get(`${serie}|${periodo}`) ?? null };

  it("por índice: valor del mes de destino sobre el de origen", () => {
    expect(
      factorDeActualizacion({ tipo: "indice", serie: "ICC", desde: "2026-10", hasta: "2026-11" }, indices),
    ).toBeCloseTo(104.9 / 102.4, 10);
  });

  it("por índice: avisa qué mes falta cargar y rechaza meses al revés", () => {
    expect(() =>
      factorDeActualizacion({ tipo: "indice", serie: "CAC", desde: "2026-10", hasta: "2026-11" }, indices),
    ).toThrow("Falta cargar el CAC de 2026-10");
    expect(
      codigo(() =>
        factorDeActualizacion({ tipo: "indice", serie: "ICC", desde: "2026-11", hasta: "2026-10" }, indices),
      ),
    ).toBe("dato_invalido");
  });

  it("por porcentaje y sin actualizar", () => {
    expect(factorDeActualizacion({ tipo: "porcentaje", porcentaje: 5 }, indices)).toBeCloseTo(1.05);
    expect(factorDeActualizacion({ tipo: "porcentaje", porcentaje: -10 }, indices)).toBeCloseTo(0.9);
    expect(factorDeActualizacion(null, indices)).toBe(1);
  });

  it("el ICC y el CAC no se aplican a precios en dólares", () => {
    const icc = { tipo: "indice", serie: "ICC", desde: "2026-10", hasta: "2026-11" } as const;
    expect(codigo(() => validarActualizacion("USD", icc))).toBe("dato_invalido");
    expect(() => validarActualizacion("ARS", icc)).not.toThrow();
    expect(() => validarActualizacion("USD", { tipo: "porcentaje", porcentaje: 3 })).not.toThrow();
  });
});

describe("versiones", () => {
  it("una copia actualizada es un borrador nuevo con los precios multiplicados y su origen", () => {
    const base = version({
      estado: "aprobado",
      enviada_el: "2026-12-02",
      respondida_el: "2026-12-03",
      revision: 4,
    });
    const copia = copiarVersion(base, {
      numero: 2,
      actualizacion: { tipo: "porcentaje", porcentaje: 10 },
      factor: 1.1,
      hoy: HOY,
      tipoCambio: { fecha: "2026-12-15", ars_por_usd: 1100 },
      por: "Otra persona",
      creadaEl: "2026-12-16T15:00:00.000Z",
    });
    expect(copia).toMatchObject({
      numero: 2,
      revision: 1,
      estado: "borrador",
      fecha: HOY,
      tipo_cambio: { fecha: "2026-12-15", ars_por_usd: 1100 },
      enviada_el: null,
      respondida_el: null,
      creada_por: "Otra persona",
      origen: { desde: 1, factor: 1.1 },
    });
    expect(copia.rubros[0]!.items[0]).toMatchObject({
      ref: "i1",
      precio_materiales: 110,
      precio_mano_obra: 55,
    });
    // La base no cambia.
    expect(base.rubros[0]!.items[0]!.precio_materiales).toBe(100);
  });

  it("una copia sin actualizar conserva la fecha y el tipo de cambio de la base", () => {
    const base = version({ tipo_cambio: { fecha: "2026-11-30", ars_por_usd: 990 } });
    const copia = copiarVersion(base, {
      numero: 2,
      actualizacion: null,
      factor: 1,
      hoy: HOY,
      tipoCambio: null,
      por: "Persona",
      creadaEl: "2026-12-16T15:00:00.000Z",
    });
    expect(copia.fecha).toBe("2026-12-01");
    expect(copia.tipo_cambio).toEqual({ fecha: "2026-11-30", ars_por_usd: 990 });
  });

  it("pone referencias nuevas a lo que no tiene y reemplaza las repetidas", () => {
    let n = 0;
    const rubros = conReferencias(
      [
        {
          ref: "r1",
          nombre: "A",
          items: [
            {
              ref: "x",
              descripcion: "1",
              unidad: "u",
              cantidad: 1,
              precio_materiales: 1,
              precio_mano_obra: 0,
            },
          ],
        },
        {
          ref: "r1",
          nombre: "B",
          items: [{ descripcion: "2", unidad: "u", cantidad: 1, precio_materiales: 1, precio_mano_obra: 0 }],
        },
      ],
      () => `nueva${++n}`,
    );
    expect(rubros.map((r) => r.ref)).toEqual(["r1", "nueva1"]);
    expect(rubros.map((r) => r.items[0]!.ref)).toEqual(["x", "nueva2"]);
  });
});

describe("estados de una versión", () => {
  const enviar = (v: VersionGuardada) =>
    cambiarEstado(v, { estado: "enviado", fecha: "2026-12-10", nota: null }, HOY, "Persona");

  it("borrador → enviado → aprobado, con fechas y quién", () => {
    const enviada = enviar(version());
    expect(enviada).toMatchObject({ estado: "enviado", enviada_el: "2026-12-10", estado_por: "Persona" });
    const aprobada = cambiarEstado(
      enviada,
      { estado: "aprobado", fecha: "2026-12-12", nota: "Por WhatsApp" },
      HOY,
      "Persona",
    );
    expect(aprobada).toMatchObject({
      estado: "aprobado",
      respondida_el: "2026-12-12",
      estado_nota: "Por WhatsApp",
    });
  });

  it("rechaza saltos, fechas futuras, respuestas antes del envío y envíos vacíos", () => {
    expect(
      codigo(() => cambiarEstado(version(), { estado: "aprobado", fecha: HOY, nota: null }, HOY, "P")),
    ).toBe("transicion_invalida");
    expect(
      codigo(() =>
        cambiarEstado(version(), { estado: "enviado", fecha: "2026-12-17", nota: null }, HOY, "P"),
      ),
    ).toBe("dato_invalido");
    expect(
      codigo(() =>
        cambiarEstado(enviar(version()), { estado: "rechazado", fecha: "2026-12-09", nota: null }, HOY, "P"),
      ),
    ).toBe("dato_invalido");
    expect(codigo(() => enviar(version({ rubros: [{ ref: "r", nombre: "Vacío", items: [] }] })))).toBe(
      "dato_invalido",
    );
    const aprobada = cambiarEstado(
      enviar(version()),
      { estado: "aprobado", fecha: HOY, nota: null },
      HOY,
      "P",
    );
    expect(
      codigo(() => cambiarEstado(aprobada, { estado: "borrador", fecha: HOY, nota: null }, HOY, "P")),
    ).toBe("transicion_invalida");
  });

  it("un enviado por error vuelve a borrador y pierde la fecha de envío", () => {
    const vuelta = cambiarEstado(enviar(version()), { estado: "borrador", fecha: HOY, nota: null }, HOY, "P");
    expect(vuelta).toMatchObject({ estado: "borrador", enviada_el: null, estado_nota: null });
  });
});

describe("comparación de versiones", () => {
  it("compara por referencia: ítems cambiados, nuevos y quitados, y totales", () => {
    const a = version();
    const b = version({
      numero: 2,
      rubros: [
        {
          ref: "r1",
          nombre: "Mampostería y tabiques",
          items: [
            {
              ref: "i1",
              descripcion: "Muro",
              unidad: "m2",
              cantidad: 12,
              precio_materiales: 100,
              precio_mano_obra: 50,
            },
            {
              ref: "i9",
              descripcion: "Dintel",
              unidad: "u",
              cantidad: 2,
              precio_materiales: 50,
              precio_mano_obra: 50,
            },
          ],
        },
      ],
    });
    const c = compararVersiones(a, b);
    expect(c.moneda).toBe("ARS");
    expect(c.conversion).toBeNull();
    const [r1, r2] = c.rubros;
    expect(r1).toMatchObject({
      ref: "r1",
      nombre: "Mampostería y tabiques",
      a: 2000,
      b: 2000,
      diferencia: 0,
      variacion_pct: 0,
    });
    expect(r1!.items.map((i) => [i.ref, i.diferencia])).toEqual([
      ["i1", 300],
      ["i9", 200],
      ["i2", -500],
    ]);
    expect(r1!.items[2]!.b).toBeNull();
    expect(r2).toMatchObject({ ref: "r2", a: 500, b: null, diferencia: -500, variacion_pct: null });
    expect(c.totales).toMatchObject({ a: 3327.5, b: 2662, diferencia: -665.5, variacion_pct: -20 });
  });

  it("con monedas distintas pasa a con su tipo de cambio, y sin tipo de cambio avisa", () => {
    const enUsd = version({ moneda: "USD", tipo_cambio: { fecha: "2026-12-01", ars_por_usd: 1000 } });
    const enPesos = version({ numero: 2 });
    const c = compararVersiones(enUsd, enPesos);
    expect(c.conversion).toEqual({ fecha: "2026-12-01", ars_por_usd: 1000 });
    expect(c.totales.a).toBe(3_327_500);
    expect(codigo(() => compararVersiones(version({ moneda: "USD" }), enPesos))).toBe("falta_tipo_cambio");
  });
});
