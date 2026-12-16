import type { Cobro, Etapa } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { calcularHonorario } from "../src/modulos/proyectos/dominio/honorarios.ts";
import { eventosDelProyecto, ordenarEventos } from "../src/modulos/proyectos/dominio/lineaDeTiempo.ts";
import {
  aplicarCambioEtapa,
  etapaActual,
  etapasIniciales,
  resumirHonorarios,
  validarCobro,
  validarHonorariosConCobros,
  type Agregado,
} from "../src/modulos/proyectos/dominio/proyecto.ts";

const HOY = "2026-12-16";
const pendiente = etapasIniciales()[0]!;
const enCurso: Etapa = { ...pendiente, estado: "en_curso", inicio_el: "2026-12-01" };

const cobro = (c: Partial<Cobro> = {}): Cobro => ({
  id: 1,
  etapa: "croquis",
  fecha: "2026-12-10",
  monto: 500,
  moneda: "USD",
  medio: "transferencia",
  nota: null,
  registrado_por: "Arquitectura",
  ...c,
});

function agregado(cambios: Partial<Agregado> = {}): Agregado {
  return {
    proyecto: {
      id: 1,
      version: 1,
      nombre: "Casa",
      cliente_id: 1,
      ubicacion: { tipo: "direccion", direccion: "Calle 1", localidad: "Gualeguaychú" },
      tipo_obra: "vivienda",
      superficie_m2: 100,
      estado: "activo",
      honorario_total: { monto: 10000, moneda: "USD" },
      notas: null,
      creado_el: "2026-11-01T12:00:00.000Z",
    },
    etapas: etapasIniciales().map((e) =>
      e.clave === "croquis" ? { ...enCurso, honorario: { tipo: "porcentaje", porcentaje: 10 } } : e,
    ),
    cobros: [],
    ...cambios,
  };
}

describe("etapas del proyecto (máquina de estados)", () => {
  it("al empezar completa el inicio con hoy y al terminar el fin", () => {
    const empezada = aplicarCambioEtapa(pendiente, { estado: "en_curso" }, HOY);
    expect(empezada).toMatchObject({ estado: "en_curso", inicio_el: HOY, fin_el: null });
    const terminada = aplicarCambioEtapa(enCurso, { estado: "terminada" }, HOY);
    expect(terminada).toMatchObject({ estado: "terminada", inicio_el: "2026-12-01", fin_el: HOY });
  });

  it("reabrir borra el fin y volver a pendiente borra las fechas reales (no el fin previsto)", () => {
    const terminada: Etapa = {
      ...enCurso,
      estado: "terminada",
      fin_el: "2026-12-05",
      fin_previsto_el: "2026-12-20",
    };
    expect(aplicarCambioEtapa(terminada, { estado: "en_curso" }, HOY)).toMatchObject({ fin_el: null });
    expect(aplicarCambioEtapa(enCurso, { estado: "pendiente" }, HOY)).toMatchObject({
      inicio_el: null,
      fin_el: null,
    });
  });

  it("rechaza saltos inválidos y fechas imposibles", () => {
    const terminada: Etapa = { ...enCurso, estado: "terminada", fin_el: "2026-12-05" };
    expect(() => aplicarCambioEtapa(terminada, { estado: "pendiente" }, HOY)).toThrow(/no puede pasar/);
    expect(aplicarCambioEtapa(pendiente, { estado: "terminada" }, HOY)).toMatchObject({
      inicio_el: HOY,
      fin_el: HOY,
    });
    expect(() => aplicarCambioEtapa(pendiente, { estado: "en_curso", inicio_el: "2026-12-17" }, HOY)).toThrow(
      /futura/,
    );
    expect(() => aplicarCambioEtapa(enCurso, { estado: "terminada", fin_el: "2026-11-30" }, HOY)).toThrow(
      /anterior a su inicio/,
    );
    expect(() => aplicarCambioEtapa(enCurso, { fin_previsto_el: "2026-11-01" }, HOY)).toThrow(/fin previsto/);
  });

  it("la etapa actual es la que está en curso o, si no hay, la primera pendiente", () => {
    const etapas = etapasIniciales();
    expect(etapaActual(etapas)).toBe("croquis");
    etapas[0] = { ...etapas[0]!, estado: "terminada" };
    etapas[1] = { ...etapas[1]!, estado: "en_curso" };
    expect(etapaActual(etapas)).toBe("anteproyecto");
    expect(etapaActual(etapas.map((e) => ({ ...e, estado: "terminada" as const })))).toBeNull();
  });
});

describe("honorarios (estrategias) y cobros", () => {
  it("calcula por monto fijo o por porcentaje del total", () => {
    const base = { honorario_total: { monto: 12000, moneda: "USD" as const } };
    expect(calcularHonorario({ tipo: "monto", monto: 800, moneda: "ARS" }, base)).toEqual({
      monto: 800,
      moneda: "ARS",
    });
    expect(calcularHonorario({ tipo: "porcentaje", porcentaje: 12.5 }, base)).toEqual({
      monto: 1500,
      moneda: "USD",
    });
    expect(calcularHonorario({ tipo: "porcentaje", porcentaje: 10 }, { honorario_total: null })).toBeNull();
    expect(calcularHonorario(null, base)).toBeNull();
  });

  it("un cobro tiene que entrar en el saldo, en la moneda del honorario y no ser futuro", () => {
    const a = agregado({ cobros: [cobro({ monto: 600 })] });
    const nuevo = {
      etapa: "croquis" as const,
      fecha: HOY,
      monto: 400,
      moneda: "USD" as const,
      medio: "efectivo" as const,
      nota: null,
    };
    expect(() => validarCobro(a, nuevo, HOY)).not.toThrow();
    expect(() => validarCobro(a, { ...nuevo, monto: 400.01 }, HOY)).toThrow(/supera el saldo/);
    expect(() => validarCobro(a, { ...nuevo, moneda: "ARS" }, HOY)).toThrow(/misma moneda/);
    expect(() => validarCobro(a, { ...nuevo, fecha: "2026-12-17" }, HOY)).toThrow(/futura/);
    expect(() => validarCobro(a, { ...nuevo, etapa: "anteproyecto" }, HOY)).toThrow(/Definí el honorario/);
  });

  it("lo cobrado limita los cambios de honorario", () => {
    const a = agregado({ cobros: [cobro({ monto: 900 })] });
    expect(() => validarHonorariosConCobros(a.etapas, a.cobros, { honorario_total: null })).toThrow(
      /ya tiene cobros/,
    );
    expect(() =>
      validarHonorariosConCobros(a.etapas, a.cobros, { honorario_total: { monto: 5000, moneda: "USD" } }),
    ).toThrow(/no puede ser menor/);
    expect(() =>
      validarHonorariosConCobros(a.etapas, a.cobros, { honorario_total: { monto: 10000, moneda: "ARS" } }),
    ).toThrow(/otra moneda/);
    expect(() => validarHonorariosConCobros(a.etapas, a.cobros, a.proyecto)).not.toThrow();
  });

  it("resume honorario, cobrado y saldo por etapa y por moneda", () => {
    const a = agregado({
      cobros: [cobro({ monto: 250 }), cobro({ id: 2, monto: 250 })],
      etapas: agregado().etapas.map((e) =>
        e.clave === "anteproyecto" ? { ...e, honorario: { tipo: "monto", monto: 300000, moneda: "ARS" } } : e,
      ),
    });
    const { etapas, totales } = resumirHonorarios(a, HOY);
    expect(etapas[0]).toMatchObject({
      honorario_calculado: { monto: 1000, moneda: "USD" },
      cobrado: 500,
      saldo: 500,
    });
    expect(etapas[2]).toMatchObject({ honorario_calculado: null, cobrado: 0, saldo: null });
    expect(totales).toEqual({
      honorarios: { USD: 1000, ARS: 300000 },
      cobrado: { USD: 500 },
      saldo: { USD: 500, ARS: 300000 },
    });
  });
});

describe("línea de tiempo", () => {
  it("se arma sola con el alta, las etapas, los fines previstos y los cobros, en orden", () => {
    const a = agregado({ cobros: [cobro({ fecha: "2026-12-10" })] });
    a.etapas[0] = { ...a.etapas[0]!, fin_previsto_el: "2026-12-12" }; // en curso y vencida
    a.etapas[1] = { ...a.etapas[1]!, fin_previsto_el: "2027-01-20" };
    const eventos = ordenarEventos(eventosDelProyecto(a, HOY));
    expect(eventos.map((e) => [e.fecha, e.titulo])).toEqual([
      ["2026-11-01", "Proyecto cargado en el panel"],
      ["2026-12-01", "Empieza: Croquis preliminar"],
      ["2026-12-10", "Cobro de honorarios: US$ 500"],
      ["2026-12-12", "Atrasada: Croquis preliminar"],
      ["2027-01-20", "Fin previsto: Anteproyecto"],
    ]);
    expect(eventos[3]).toMatchObject({ atrasado: true, futuro: false });
    expect(eventos[4]).toMatchObject({ atrasado: false, futuro: true });
    expect(eventos[2]!.detalle).toBe("Croquis preliminar · Transferencia");
  });
});
