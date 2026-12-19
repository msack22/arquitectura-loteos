import { avisoDeVencimiento, diasEntre, sumarDias, type PlantillaTramite } from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { ErrorDeDominio } from "../src/compartido/errores.ts";
import {
  agregarVersion,
  cambiarEstadoVersion,
  nuevoPlano,
  type PlanoGuardado,
} from "../src/modulos/planos/dominio/plano.ts";
import { PLANTILLAS_GUALEGUAYCHU } from "../src/modulos/tramites/dominio/plantillasIniciales.ts";
import {
  cambiarEstadoTramite,
  editarTramite,
  exigirBorrable,
  tramiteAMano,
  tramiteDesdePlantilla,
  type TramiteGuardado,
} from "../src/modulos/tramites/dominio/tramite.ts";

const HOY = "2026-12-16";
const alta = { proyectoId: 3, por: "Persona", ahora: "2026-12-01T12:00:00.000Z" };
const plantilla: PlantillaTramite = {
  id: 9,
  revision: 1,
  municipio: "Gualeguaychú",
  nombre: "Permiso de obra",
  ente: "Obras Privadas",
  descripcion: "Por GualeActiva",
  requisitos: ["Planos visados", "Planilla de locales"],
  vigencia_dias: 30,
  activa: true,
};

const falla = (f: () => unknown, codigo: string) => {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(ErrorDeDominio);
    expect((e as ErrorDeDominio).codigo).toBe(codigo);
    return;
  }
  throw new Error("no falló");
};

const conId = (t: Omit<TramiteGuardado, "id">): TramiteGuardado => ({ ...t, id: 1 });
const cambiar = (
  t: TramiteGuardado,
  estado: TramiteGuardado["estado"],
  fecha: string,
  nota: string | null = null,
) => cambiarEstadoTramite(t, { estado, fecha, nota }, { hoy: HOY, por: "Persona" });

describe("fechas y avisos", () => {
  it("suma días y cuenta días sin horas ni zonas", () => {
    expect(sumarDias("2026-12-16", 30)).toBe("2027-01-15");
    expect(sumarDias("2024-02-28", 1)).toBe("2024-02-29");
    expect(diasEntre("2026-12-16", "2026-12-01")).toBe(-15);
  });

  it("avisa si vence en 15 días o menos o ya venció, y nunca si está cerrado", () => {
    expect(avisoDeVencimiento("presentado", "2026-12-31", HOY)).toBe("por_vencer");
    expect(avisoDeVencimiento("presentado", "2027-01-01", HOY)).toBeNull();
    expect(avisoDeVencimiento("observado", "2026-12-15", HOY)).toBe("vencido");
    expect(avisoDeVencimiento("presentado", HOY, HOY)).toBe("por_vencer");
    expect(avisoDeVencimiento("aprobado", "2026-12-15", HOY)).toBeNull();
    expect(avisoDeVencimiento("pendiente", null, HOY)).toBeNull();
  });
});

describe("trámites", () => {
  it("copia la plantilla (sus requisitos sin cumplir) y no se crea de una desactivada", () => {
    const t = tramiteDesdePlantilla(plantilla, alta);
    expect(t).toMatchObject({
      plantilla_id: 9,
      nombre: "Permiso de obra",
      estado: "pendiente",
      vigencia_dias: 30,
      requisitos: [
        { texto: "Planos visados", listo: false },
        { texto: "Planilla de locales", listo: false },
      ],
      historial: [],
    });
    falla(() => tramiteDesdePlantilla({ ...plantilla, activa: false }, alta), "plantilla_inactiva");
    expect(tramiteAMano({ municipio: "X", nombre: "Otro", ente: "Ente" }, alta)).toMatchObject({
      plantilla_id: null,
      requisitos: [],
    });
  });

  it("al presentarlo propone el vencimiento; al aprobarlo lo cierra; deshacer reabre", () => {
    let t = conId(tramiteDesdePlantilla(plantilla, alta));
    t = cambiar(t, "presentado", "2026-12-10");
    expect(t).toMatchObject({ estado: "presentado", presentado_el: "2026-12-10", vence_el: "2027-01-09" });
    t = cambiar(t, "observado", "2026-12-12", "Falta la planilla de locales");
    t = cambiar(t, "presentado", "2026-12-14");
    // La primera presentación queda; el vencimiento ya propuesto no se pisa.
    expect(t).toMatchObject({ presentado_el: "2026-12-10", vence_el: "2027-01-09", revision: 4 });
    t = cambiar(t, "aprobado", "2026-12-15");
    expect(t).toMatchObject({ estado: "aprobado", resuelto_el: "2026-12-15" });
    t = cambiar(t, "presentado", "2026-12-15");
    expect(t.resuelto_el).toBeNull();
    expect(t.historial.map((p) => p.estado)).toEqual([
      "presentado",
      "observado",
      "presentado",
      "aprobado",
      "presentado",
    ]);
    expect(t.historial[1]!.nota).toBe("Falta la planilla de locales");
  });

  it("rechaza saltos de estado, fechas futuras y fechas anteriores al último cambio", () => {
    const t = conId(tramiteDesdePlantilla(plantilla, alta));
    falla(() => cambiar(t, "aprobado", "2026-12-10"), "conflicto");
    falla(() => cambiar(t, "presentado", "2026-12-17"), "tramite_invalido");
    const presentado = cambiar(t, "presentado", "2026-12-10");
    falla(() => cambiar(presentado, "observado", "2026-12-09"), "tramite_invalido");
  });

  it("la tasa pagada necesita monto; los requisitos no se repiten; los documentos sin duplicados", () => {
    const t = conId(tramiteDesdePlantilla(plantilla, alta));
    const datos = {
      expediente: "EXP-1",
      vence_el: null,
      tasa: null,
      tasa_pagada_el: null,
      requisitos: [{ texto: "Planos", listo: true }],
      documentos: ["0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf", "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf"],
      nota: null,
    };
    expect(editarTramite(t, datos, HOY).documentos).toHaveLength(1);
    falla(() => editarTramite(t, { ...datos, tasa_pagada_el: "2026-12-10" }, HOY), "tramite_invalido");
    falla(
      () =>
        editarTramite(t, { ...datos, tasa: { moneda: "ARS", monto: 10 }, tasa_pagada_el: "2026-12-17" }, HOY),
      "tramite_invalido",
    );
    falla(
      () =>
        editarTramite(
          t,
          { ...datos, requisitos: [...datos.requisitos, { texto: "planos", listo: false }] },
          HOY,
        ),
      "tramite_invalido",
    );
  });

  it("solo se borra si nunca tuvo movimientos", () => {
    const t = conId(tramiteDesdePlantilla(plantilla, alta));
    expect(() => exigirBorrable(t)).not.toThrow();
    falla(() => exigirBorrable(cambiar(t, "no_corresponde", HOY)), "conflicto");
  });

  it("las plantillas iniciales de Gualeguaychú son válidas y no repiten nombres", async () => {
    const { PlantillaTramiteEntradaSchema } = await import("@asociados/shared");
    for (const p of PLANTILLAS_GUALEGUAYCHU)
      expect(() => PlantillaTramiteEntradaSchema.parse(p)).not.toThrow();
    const nombres = PLANTILLAS_GUALEGUAYCHU.map((p) => p.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
  });
});

describe("planos", () => {
  const A = "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf";
  const B = "1b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf";
  const c = { por: "Persona", ahora: "2026-12-10T12:00:00.000Z" };
  const plano = (): PlanoGuardado => ({
    ...nuevoPlano(
      { nombre: "Planta baja", categoria: "municipal", archivo: A, nota: null },
      { ...c, proyectoId: 3 },
    ),
    id: 1,
  });
  const estado = (
    p: PlanoGuardado,
    numero: number,
    e: "borrador" | "visado" | "conforme_a_obra",
    fecha = HOY,
  ) => cambiarEstadoVersion(p, numero, { estado: e, fecha }, { por: "Persona", hoy: HOY });

  it("cada PDF nuevo es la versión siguiente, en borrador, y no se repite", () => {
    const p = agregarVersion(plano(), { archivo: B, nota: "Corrige baño" }, c);
    expect(p.versiones.map((v) => [v.numero, v.estado])).toEqual([
      [1, "borrador"],
      [2, "borrador"],
    ]);
    expect(p.revision).toBe(2);
    falla(() => agregarVersion(p, { archivo: A, nota: null }, c), "plano_invalido");
  });

  it("visado con la fecha del sello; conforme a obra solo la última; se puede deshacer", () => {
    let p = estado(plano(), 1, "visado", "2026-11-30");
    expect(p.versiones[0]).toMatchObject({
      estado: "visado",
      estado_el: "2026-11-30",
      estado_por: "Persona",
    });
    p = agregarVersion(p, { archivo: B, nota: null }, c);
    falla(() => estado(p, 1, "conforme_a_obra"), "plano_invalido");
    falla(() => estado(p, 2, "conforme_a_obra"), "conflicto");
    p = estado(estado(p, 2, "visado"), 2, "conforme_a_obra");
    expect(p.versiones[1]!.estado).toBe("conforme_a_obra");
    p = estado(p, 1, "borrador");
    expect(p.versiones[0]).toMatchObject({ estado: "borrador", estado_el: null, estado_por: null });
    falla(() => estado(p, 2, "visado", "2026-12-17"), "plano_invalido");
    falla(() => estado(p, 7, "visado"), "no_encontrado");
  });
});
