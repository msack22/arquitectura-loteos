import type { LoteGeoJSON } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import {
  aplicarCambio,
  estadoVigente,
  planificarImportacion,
  type LoteGuardado,
} from "../src/modulos/loteos/dominio/lote.ts";
import { fechaEnArgentina, sumarDias } from "../src/compartido/reloj.ts";

const HOY = "2026-12-16";
const anillos: LoteGuardado["anillos"] = [
  [
    [-58.5, -33],
    [-58.5, -33.001],
    [-58.501, -33.001],
    [-58.5, -33],
  ],
];
const lote = (cambios: Partial<LoteGuardado> = {}): LoteGuardado => ({
  id: "A-1",
  manzana: "A",
  lote: 1,
  superficie_m2: 800,
  precio_usd: 30000,
  estado: "disponible",
  reserva_vence_el: null,
  anillos,
  ...cambios,
});
const ctx = { hoy: HOY, esAdmin: false };

describe("fechas", () => {
  it("usa el día de Argentina, no el de UTC", () => {
    expect(fechaEnArgentina(new Date("2026-12-17T02:00:00Z"))).toBe("2026-12-16");
    expect(sumarDias("2026-12-30", 3)).toBe("2027-01-02");
  });
});

describe("estado del lote", () => {
  it("una reserva vencida cuenta como disponible; la del día sigue vigente", () => {
    expect(estadoVigente(lote({ estado: "reservado", reserva_vence_el: "2026-12-15" }), HOY).estado).toBe(
      "disponible",
    );
    expect(estadoVigente(lote({ estado: "reservado", reserva_vence_el: HOY }), HOY).estado).toBe("reservado");
  });

  it("reservar exige un vencimiento válido", () => {
    expect(() => aplicarCambio(lote(), { estado: "reservado" }, ctx)).toThrow(/hasta qué día/);
    expect(() => aplicarCambio(lote(), { estado: "reservado", reserva_vence_el: "2026-12-01" }, ctx)).toThrow(
      /entre hoy/,
    );
    expect(() => aplicarCambio(lote(), { estado: "reservado", reserva_vence_el: "2027-12-01" }, ctx)).toThrow(
      /entre hoy/,
    );
    const { lote: l, diferencias } = aplicarCambio(
      lote(),
      { estado: "reservado", reserva_vence_el: "2026-12-30" },
      ctx,
    );
    expect(l.estado).toBe("reservado");
    expect(diferencias.map((d) => d.campo)).toEqual(["estado", "reserva_vence_el"]);
  });

  it("al liberar o vender se borra el vencimiento", () => {
    const reservado = lote({ estado: "reservado", reserva_vence_el: "2026-12-30" });
    expect(aplicarCambio(reservado, { estado: "vendido" }, ctx).lote.reserva_vence_el).toBeNull();
    expect(() => aplicarCambio(lote(), { reserva_vence_el: "2026-12-30" }, ctx)).toThrow(
      /Solo un lote reservado/,
    );
  });

  it("un vendido no pasa a reservado y solo administración anula una venta", () => {
    const vendido = lote({ estado: "vendido" });
    expect(() =>
      aplicarCambio(vendido, { estado: "reservado", reserva_vence_el: "2026-12-30" }, ctx),
    ).toThrow(/no puede pasar/);
    expect(() => aplicarCambio(vendido, { estado: "disponible" }, ctx)).toThrow(/administración/);
    expect(aplicarCambio(vendido, { estado: "disponible" }, { ...ctx, esAdmin: true }).lote.estado).toBe(
      "disponible",
    );
  });

  it("registra solo lo que cambió, incluido el vencimiento automático de una reserva", () => {
    expect(aplicarCambio(lote(), { precio_usd: 30000 }, ctx).diferencias).toEqual([]);
    expect(aplicarCambio(lote(), { precio_usd: 32000 }, ctx).diferencias).toEqual([
      { campo: "precio_usd", antes: "30000", despues: "32000" },
    ]);
    const vencida = lote({ estado: "reservado", reserva_vence_el: "2026-12-10" });
    expect(aplicarCambio(vencida, { precio_usd: 31000 }, ctx).diferencias.map((d) => d.campo)).toEqual([
      "estado",
      "reserva_vence_el",
      "precio_usd",
    ]);
  });
});

describe("importación del plano", () => {
  const feature = (id: string, estado: LoteGeoJSON["properties"]["estado"] = "disponible"): LoteGeoJSON => ({
    type: "Feature",
    geometry: { type: "Polygon", coordinates: anillos },
    properties: {
      id,
      manzana: "A",
      lote: Number(id.split("-")[1]),
      superficie_m2: 900,
      precio_usd: 1,
      estado,
    },
  });

  it("conserva estado, precio y reserva de los lotes que ya existían", () => {
    const existentes = [lote({ estado: "reservado", reserva_vence_el: "2026-12-30", precio_usd: 40000 })];
    const plan = planificarImportacion(existentes, [feature("A-1"), feature("A-2")], HOY);
    expect(plan.resultado).toEqual({ nuevos: 1, actualizados: 1, borrados: 0 });
    expect(plan.guardar[0]).toMatchObject({ estado: "reservado", precio_usd: 40000, superficie_m2: 900 });
  });

  it("no borra lotes reservados o vendidos que faltan en el archivo", () => {
    expect(() => planificarImportacion([lote({ estado: "vendido" })], [feature("A-2")], HOY)).toThrow(
      /A-1 \(vendido\)/,
    );
    expect(planificarImportacion([lote()], [feature("A-2")], HOY).borrar).toEqual(["A-1"]);
  });

  it("un lote nuevo reservado entra con 30 días de reserva", () => {
    expect(planificarImportacion([], [feature("A-1", "reservado")], HOY).guardar[0]?.reserva_vence_el).toBe(
      "2027-01-15",
    );
  });
});
