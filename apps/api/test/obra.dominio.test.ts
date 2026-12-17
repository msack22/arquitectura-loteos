import type { Contacto, Gasto } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { ErrorDeDominio } from "../src/compartido/errores.ts";
import {
  calcularCertificado,
  cambiarEstadoCertificado,
  editarCertificado,
  nuevoCertificado,
  type CertificadoGuardado,
} from "../src/modulos/obra/dominio/certificado.ts";
import { anularGasto, montoEn, nuevoGasto } from "../src/modulos/obra/dominio/gasto.ts";
import {
  exigirAprobada,
  precioRubro,
  presupuestadoRubro,
  type PresupuestoReferencia,
  type VersionReferencia,
} from "../src/modulos/obra/dominio/referencia.ts";
import { armarTablero } from "../src/modulos/obra/dominio/tablero.ts";

/** Costo directo 1000 (600 + 400), con gastos generales e IVA el total es 1210. */
const version: VersionReferencia = {
  numero: 2,
  estado: "aprobado",
  moneda: "ARS",
  fecha: "2026-12-01",
  iva_pct: 10,
  rubros: [
    { ref: "mam", nombre: "Mampostería", total: 600 },
    { ref: "pin", nombre: "Pintura", total: 400 },
  ],
  costo_directo: 1000,
  total: 1210,
};
const presupuesto: PresupuestoReferencia = {
  id: 7,
  titulo: "Obra",
  proyecto: { id: 3, nombre: "Casa", cliente: "Cliente", ubicacion: "Calle Falsa 123" },
  versiones: [{ ...version, numero: 1, estado: "enviado" }, version],
};
const ctx = { hoy: "2026-12-16", por: "Persona", ahora: "2026-12-16T15:00:00.000Z" };

const errorCon = (fn: () => unknown, codigo: string) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ErrorDeDominio);
    expect((e as ErrorDeDominio).codigo).toBe(codigo);
    return (e as ErrorDeDominio).message;
  }
  throw new Error("no tiró error");
};

const certificado = (n: number, avances: [string, number][], cambios: Partial<CertificadoGuardado> = {}) => ({
  id: n,
  presupuesto_id: 7,
  numero: n,
  version_numero: 2,
  revision: 1,
  estado: "emitido" as const,
  fecha: "2026-12-10",
  avances: avances.map(([rubro_ref, acumulado_pct]) => ({ rubro_ref, acumulado_pct })),
  fotos: [],
  nota: null,
  creado_por: "Persona",
  creado_el: ctx.ahora,
  emitido_el: "2026-12-10",
  cobrado_el: null,
  estado_por: "Persona",
  ...cambios,
});

describe("referencia del presupuesto", () => {
  it("la obra se mide contra la última versión aprobada", () => {
    expect(exigirAprobada(presupuesto).numero).toBe(2);
    errorCon(
      () => exigirAprobada({ ...presupuesto, versiones: [presupuesto.versiones[0]!] }),
      "sin_version_aprobada",
    );
  });

  it("el precio del rubro es su parte del total; lo presupuestado para gastos es costo directo + IVA", () => {
    expect(precioRubro(version, version.rubros[0]!)).toBe(726);
    expect(presupuestadoRubro(version, version.rubros[0]!)).toBe(660);
    expect(precioRubro({ ...version, costo_directo: 0 }, version.rubros[0]!)).toBe(0);
  });
});

describe("gastos", () => {
  const entrada = {
    fecha: "2026-12-05",
    rubro_ref: "mam",
    proveedor_id: 4,
    descripcion: "Ladrillos",
    moneda: "ARS" as const,
    monto: 300,
    comprobante: null,
  };
  const proveedor: Contacto = {
    id: 4,
    tipo: "proveedor",
    nombre: "Corralón",
    telefono: null,
    email: null,
    cuit: null,
    notas: null,
  };
  const base = { presupuestoId: 7, version, proveedor, tipoCambio: null, ...ctx };

  it("guarda el nombre del rubro y no guarda tipo de cambio si la moneda es la del presupuesto", () => {
    const g = nuevoGasto(entrada, base);
    expect(g).toMatchObject({
      rubro_ref: "mam",
      rubro_nombre: "Mampostería",
      tipo_cambio: null,
      anulado: null,
    });
    expect(montoEn({ ...g, id: 1 }, "ARS")).toBe(300);
  });

  it("en otra moneda necesita el tipo de cambio de su fecha y lo guarda", () => {
    const usd = { ...entrada, moneda: "USD" as const, monto: 2.5 };
    const msj = errorCon(() => nuevoGasto(usd, base), "falta_tipo_cambio");
    expect(msj).toContain("2026-12-05");
    const tc = { fecha: "2026-12-04", ars_por_usd: 1000 };
    const g = nuevoGasto(usd, { ...base, tipoCambio: tc });
    expect(g.tipo_cambio).toEqual(tc);
    expect(montoEn({ ...g, id: 1 }, "ARS")).toBe(2500);
    expect(montoEn({ ...g, id: 1, tipo_cambio: null }, "ARS")).toBeNull();
  });

  it("valida fecha, rubro y proveedor", () => {
    errorCon(() => nuevoGasto({ ...entrada, fecha: "2026-12-17" }, base), "dato_invalido");
    errorCon(() => nuevoGasto({ ...entrada, rubro_ref: "otro" }, base), "dato_invalido");
    errorCon(() => nuevoGasto(entrada, { ...base, proveedor: null }), "dato_invalido");
    errorCon(
      () => nuevoGasto(entrada, { ...base, proveedor: { ...proveedor, tipo: "cliente" } }),
      "dato_invalido",
    );
    expect(nuevoGasto({ ...entrada, rubro_ref: null, proveedor_id: null }, base).rubro_nombre).toBeNull();
  });

  it("se anula una sola vez", () => {
    const g = { ...nuevoGasto(entrada, base), id: 1 };
    const anulado = anularGasto(g, "Repetido", "Persona", ctx.ahora);
    expect(anulado.anulado).toEqual({ por: "Persona", el: ctx.ahora, motivo: "Repetido" });
    expect(() => anularGasto(anulado, "Otra vez", "Persona", ctx.ahora)).toThrow("ya está anulado");
  });
});

describe("certificados", () => {
  it("el primero parte de cero y el siguiente del avance del anterior", () => {
    const primero = nuevoCertificado([], presupuesto, version, ctx);
    expect(primero).toMatchObject({ numero: 1, version_numero: 2, estado: "borrador", fecha: ctx.hoy });
    expect(primero.avances).toEqual([
      { rubro_ref: "mam", acumulado_pct: 0 },
      { rubro_ref: "pin", acumulado_pct: 0 },
    ]);
    const segundo = nuevoCertificado([certificado(1, [["mam", 50]])], presupuesto, version, ctx);
    expect(segundo.numero).toBe(2);
    expect(segundo.avances[0]).toEqual({ rubro_ref: "mam", acumulado_pct: 50 });
  });

  it("no deja dos borradores", () => {
    const borrador = certificado(1, [], { estado: "borrador", emitido_el: null });
    expect(() => nuevoCertificado([borrador], presupuesto, version, ctx)).toThrow(
      "Ya hay un certificado en borrador",
    );
  });

  it("cobra lo que avanzó desde el anterior, sobre el precio final del rubro", () => {
    const anterior = certificado(1, [["mam", 50]]);
    const actual = certificado(2, [
      ["mam", 75],
      ["pin", 10],
    ]);
    const c = calcularCertificado(actual, version, anterior);
    expect(c.rubros[0]).toMatchObject({
      precio: 726,
      anterior_pct: 50,
      acumulado_pct: 75,
      avance_pct: 25,
      monto: 181.5,
    });
    expect(c.rubros[1]).toMatchObject({ precio: 484, anterior_pct: 0, avance_pct: 10, monto: 48.4 });
    expect(c.monto).toBe(229.9);
    expect(c.acumulado).toBe(592.9);
  });

  it("al editar, ningún rubro retrocede y la fecha no va antes del anterior", () => {
    const anterior = certificado(1, [["mam", 50]]);
    const borrador = certificado(2, [["mam", 50]], { estado: "borrador", emitido_el: null });
    const ctxEdicion = { version, anterior, hoy: ctx.hoy };
    const datos = {
      fecha: "2026-12-12",
      avances: [{ rubro_ref: "mam", acumulado_pct: 40 }],
      fotos: [],
      nota: null,
    };
    expect(errorCon(() => editarCertificado(borrador, datos, ctxEdicion), "dato_invalido")).toContain(
      "Mampostería",
    );
    errorCon(
      () => editarCertificado(borrador, { ...datos, avances: [], fecha: "2026-12-01" }, ctxEdicion),
      "dato_invalido",
    );
    errorCon(
      () =>
        editarCertificado(
          borrador,
          { ...datos, avances: [{ rubro_ref: "x", acumulado_pct: 1 }] },
          ctxEdicion,
        ),
      "dato_invalido",
    );
    const editado = editarCertificado(
      borrador,
      { ...datos, avances: [{ rubro_ref: "pin", acumulado_pct: 30 }], fotos: ["a.jpg", "a.jpg"] },
      ctxEdicion,
    );
    expect(editado.revision).toBe(2);
    expect(editado.fotos).toEqual(["a.jpg"]);
    // El rubro que no vino queda con el avance del anterior.
    expect(editado.avances).toEqual([
      { rubro_ref: "mam", acumulado_pct: 50 },
      { rubro_ref: "pin", acumulado_pct: 30 },
    ]);
    errorCon(() => editarCertificado(anterior, datos, ctxEdicion), "certificado_cerrado");
  });

  it("estados: emitir, cobrar y deshacer un paso", () => {
    const borrador = certificado(1, [["mam", 10]], { estado: "borrador", emitido_el: null });
    const base = { hoy: ctx.hoy, por: "Persona", esUltimo: true, monto: 72.6 };
    errorCon(
      () =>
        cambiarEstadoCertificado(borrador, { estado: "emitido", fecha: "2026-12-11" }, { ...base, monto: 0 }),
      "dato_invalido",
    );
    errorCon(
      () => cambiarEstadoCertificado(borrador, { estado: "cobrado", fecha: "2026-12-11" }, base),
      "transicion_invalida",
    );
    errorCon(
      () => cambiarEstadoCertificado(borrador, { estado: "emitido", fecha: "2026-12-17" }, base),
      "dato_invalido",
    );
    errorCon(
      () => cambiarEstadoCertificado(borrador, { estado: "emitido", fecha: "2026-12-01" }, base),
      "dato_invalido",
    );

    const emitido = cambiarEstadoCertificado(borrador, { estado: "emitido", fecha: "2026-12-11" }, base);
    expect(emitido).toMatchObject({ estado: "emitido", emitido_el: "2026-12-11", revision: 2 });
    errorCon(
      () => cambiarEstadoCertificado(emitido, { estado: "cobrado", fecha: "2026-12-10" }, base),
      "dato_invalido",
    );
    const cobrado = cambiarEstadoCertificado(emitido, { estado: "cobrado", fecha: "2026-12-15" }, base);
    expect(cobrado).toMatchObject({ estado: "cobrado", cobrado_el: "2026-12-15" });
    expect(
      cambiarEstadoCertificado(cobrado, { estado: "emitido", fecha: ctx.hoy }, base).cobrado_el,
    ).toBeNull();

    errorCon(
      () =>
        cambiarEstadoCertificado(
          emitido,
          { estado: "borrador", fecha: ctx.hoy },
          { ...base, esUltimo: false },
        ),
      "dato_invalido",
    );
    expect(
      cambiarEstadoCertificado(emitido, { estado: "borrador", fecha: ctx.hoy }, base).emitido_el,
    ).toBeNull();
  });
});

describe("tablero", () => {
  const gasto = (id: number, cambios: Partial<Gasto>): Gasto => ({
    id,
    fecha: "2026-12-05",
    rubro_ref: "mam",
    rubro: "Mampostería",
    proveedor: null,
    descripcion: "Gasto",
    moneda: "ARS",
    monto: 100,
    tipo_cambio: null,
    monto_presupuesto: 100,
    comprobante: null,
    cargado_por: "Persona",
    cargado_el: ctx.ahora,
    anulado: null,
    ...cambios,
  });

  it("compara por rubro, no suma anulados y separa lo cobrado de lo que falta cobrar", () => {
    const gastos = [
      gasto(1, { monto: 700, monto_presupuesto: 700 }),
      gasto(2, { monto: 500, monto_presupuesto: 500, anulado: { por: "P", el: ctx.ahora, motivo: "x" } }),
      gasto(3, { rubro_ref: null, rubro: null, monto: 50, monto_presupuesto: 50 }),
      gasto(4, { rubro_ref: "viejo", rubro: "Rubro de otra versión", monto_presupuesto: 30 }),
      gasto(5, { moneda: "USD", monto: 1, monto_presupuesto: null }),
    ];
    const certificados = [
      certificado(1, [["mam", 50]], { estado: "cobrado", cobrado_el: "2026-12-12" }),
      certificado(2, [["mam", 75]]),
      certificado(3, [["mam", 100]], { estado: "borrador", emitido_el: null }),
    ];
    const t = armarTablero(presupuesto, gastos, certificados);
    expect(t.version).toEqual({ numero: 2, moneda: "ARS", fecha: "2026-12-01", total: 1210 });
    const [mam, pin, viejo] = t.rubros;
    expect(mam).toMatchObject({
      presupuestado: 660,
      gastado: 700,
      desvio: 40,
      consumido_pct: 106.06,
      avance_pct: 75,
    });
    expect(pin).toMatchObject({ presupuestado: 440, gastado: 0, consumido_pct: 0, avance_pct: 0 });
    expect(viejo).toMatchObject({
      ref: "viejo",
      nombre: "Rubro de otra versión",
      presupuestado: 0,
      consumido_pct: null,
    });
    expect(t.sin_rubro).toBe(50);
    expect(t.sin_convertir).toBe(1);
    expect(t.totales).toEqual({
      presupuestado: 1100,
      gastado: 780,
      desvio: -320,
      consumido_pct: 70.91,
      total_obra: 1210,
      certificado: 544.5,
      cobrado: 363,
      a_cobrar: 181.5,
      falta_certificar: 665.5,
    });
    expect(t.gastos.map((g) => g.id)).toEqual([5, 4, 3, 2, 1]);
    expect(t.certificados.map((c) => [c.numero, c.monto])).toEqual([
      [3, 181.5],
      [2, 181.5],
      [1, 363],
    ]);
  });

  it("sin versión aprobada queda vacío", () => {
    const t = armarTablero({ ...presupuesto, versiones: [presupuesto.versiones[0]!] }, [], []);
    expect(t.version).toBeNull();
    expect(t.rubros).toEqual([]);
    expect(t.totales.total_obra).toBe(0);
  });
});
