/**
 * Pruebas de contrato (sustitución de Liskov): las implementaciones en memoria y en Postgres/PostGIS de cada
 * puerto tienen que comportarse igual. La parte de Postgres corre si hay TEST_DATABASE_URL (en CI, siempre).
 */
import { join } from "node:path";
import type { LoteGeoJSON, PropiedadEntrada } from "@asociados/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrar } from "../src/compartido/migraciones.ts";
import { crearPool, type Pool } from "../src/compartido/postgres.ts";
import type { Repositorios } from "../src/contenedor.ts";
import { SesionesEnMemoria, UsuariosEnMemoria } from "../src/modulos/auth/infraestructura/memoria.ts";
import { SesionesPostgres, UsuariosPostgres } from "../src/modulos/auth/infraestructura/postgres.ts";
import {
  ConsultasEnMemoria,
  ConsultasPostgres,
} from "../src/modulos/consultas/infraestructura/repositorios.ts";
import type { LoteGuardado } from "../src/modulos/loteos/dominio/lote.ts";
import { LoteosEnMemoria } from "../src/modulos/loteos/infraestructura/memoria.ts";
import { LoteosPostgres } from "../src/modulos/loteos/infraestructura/postgres.ts";
import { PropiedadesEnMemoria } from "../src/modulos/propiedades/infraestructura/memoria.ts";
import { PropiedadesPostgres } from "../src/modulos/propiedades/infraestructura/postgres.ts";

const URL_PRUEBA = process.env.TEST_DATABASE_URL;

const propiedad = (titulo: string, operacion: PropiedadEntrada["operacion"] = "venta") => ({
  slug: titulo.toLowerCase().replaceAll(" ", "-"),
  titulo,
  operacion,
  tipo: "terreno" as const,
  estado: "disponible" as const,
  localidad: "Gualeguaychú",
  precio: { monto: 25000, moneda: "USD" as const },
  cochera: false,
  servicios: ["agua" as const],
  descripcion: "Ejemplo.",
  fotos: [],
  ubicacion: { lat: -33.01, lon: -58.52 },
  destacada: false,
});

const anillo = (x: number): LoteGeoJSON["geometry"]["coordinates"] => [
  [
    [-58.5 + x, -33],
    [-58.5 + x, -33.0004],
    [-58.5002 + x, -33.0004],
    [-58.5002 + x, -33],
    [-58.5 + x, -33],
  ],
];

const lote = (id: string, n: number, cambios: Partial<LoteGuardado> = {}): LoteGuardado => ({
  id,
  manzana: "A",
  lote: n,
  superficie_m2: 800,
  precio_usd: 30000.5,
  estado: "disponible",
  reserva_vence_el: null,
  anillos: anillo(n * 0.0003),
  ...cambios,
});

const datosLoteo = { nombre: "Loteo de prueba", localidad: "Gualeguaychú", altura_referencia_m: 30 };

function contrato(nombre: string, crear: () => Promise<Repositorios>) {
  describe(`repositorios: ${nombre}`, () => {
    let r: Repositorios;
    beforeEach(async () => {
      r = await crear();
    });

    it("propiedades: crea con id nuevo, lee, actualiza y lista", async () => {
      const a = await r.propiedades.crear(propiedad("Terreno uno"));
      const b = await r.propiedades.crear(propiedad("Terreno dos"));
      expect(b.id).toBeGreaterThan(a.id);
      expect(await r.propiedades.obtener(a.id)).toEqual(a);
      const editada = await r.propiedades.actualizar(a.id, {
        ...propiedad("Terreno uno editado"),
        destacada: true,
      });
      expect(editada).toMatchObject({ id: a.id, titulo: "Terreno uno editado", destacada: true });
      expect(await r.propiedades.actualizar(99999, propiedad("No existe"))).toBeNull();
      expect((await r.propiedades.listar()).map((p) => p.id).sort()).toEqual([a.id, b.id].sort());
    });

    it("loteos: importa, devuelve el polígono igual y reemplaza lotes", async () => {
      const p = await r.propiedades.crear(propiedad("Loteo", "loteo"));
      expect(await r.loteos.loteo(p.id)).toBeNull();
      await r.loteos.importar(p.id, datosLoteo, [lote("A-2", 2), lote("A-1", 1)], []);
      const loteo = await r.loteos.loteo(p.id);
      expect(loteo?.datos).toEqual(datosLoteo);
      expect(loteo?.lotes.map((l) => l.id)).toEqual(["A-1", "A-2"]);
      expect(loteo?.lotes[0]).toEqual(lote("A-1", 1));

      await r.loteos.importar(p.id, { ...datosLoteo, nombre: "Otro nombre" }, [lote("A-3", 3)], ["A-1"]);
      const despues = await r.loteos.loteo(p.id);
      expect(despues?.datos.nombre).toBe("Otro nombre");
      expect(despues?.lotes.map((l) => l.id)).toEqual(["A-2", "A-3"]);
    });

    it("loteos: guarda un cambio con su historial y rechaza uno basado en datos viejos", async () => {
      const p = await r.propiedades.crear(propiedad("Loteo", "loteo"));
      await r.loteos.importar(p.id, datosLoteo, [lote("A-1", 1)], []);
      const antes = (await r.loteos.lote(p.id, "A-1"))!;
      const despues = { ...antes, estado: "reservado" as const, reserva_vence_el: "2026-12-30" };
      const registro = {
        fecha: "2026-12-16T15:00:00.000Z",
        usuario: "Ventas",
        campo: "estado" as const,
        antes: "disponible",
        despues: "reservado",
      };
      expect(await r.loteos.guardarCambio(p.id, antes, despues, [registro])).toBe(true);
      expect(await r.loteos.lote(p.id, "A-1")).toEqual(despues);
      expect(await r.loteos.historial(p.id, "A-1")).toEqual([registro]);
      // Alguien más ya lo cambió: el segundo cambio basado en `antes` no pisa nada.
      expect(await r.loteos.guardarCambio(p.id, antes, { ...antes, precio_usd: 1 }, [])).toBe(false);
      expect((await r.loteos.lote(p.id, "A-1"))?.precio_usd).toBe(30000.5);
      expect(await r.loteos.lote(p.id, "Z-9")).toBeNull();
    });

    it("usuarios y sesiones", async () => {
      const u = await r.usuarios.crear({
        email: "ventas@ejemplo.test",
        nombre: "Ventas",
        rol: "ventas",
        hash: "x",
      });
      expect(await r.usuarios.porEmail("ventas@ejemplo.test")).toEqual(u);
      expect(await r.usuarios.porId(u.id)).toEqual(u);
      expect(await r.usuarios.porEmail("otra@ejemplo.test")).toBeNull();
      const sesion = {
        hashToken: "abc",
        usuarioId: u.id,
        csrf: "c".repeat(43),
        creadaEl: new Date("2026-12-16T15:00:00Z"),
        usadaEl: new Date("2026-12-16T15:00:00Z"),
      };
      await r.sesiones.guardar(sesion);
      await r.sesiones.marcarUso("abc", new Date("2026-12-16T16:00:00Z"));
      expect((await r.sesiones.obtener("abc"))?.usadaEl.toISOString()).toBe("2026-12-16T16:00:00.000Z");
      await r.sesiones.borrar("abc");
      expect(await r.sesiones.obtener("abc")).toBeNull();
    });

    it("consultas: las más recientes primero", async () => {
      await r.consultas.guardar({
        fecha: "2026-12-16T10:00:00.000Z",
        origen: "ficha",
        propiedad_id: 3,
        lote_id: null,
      });
      await r.consultas.guardar({
        fecha: "2026-12-16T11:00:00.000Z",
        origen: "lote",
        propiedad_id: 1,
        lote_id: "A-1",
      });
      const lista = await r.consultas.ultimas(10);
      expect(lista.map((c) => c.origen)).toEqual(["lote", "ficha"]);
      expect(lista[0]).toMatchObject({ fecha: "2026-12-16T11:00:00.000Z", propiedad_id: 1, lote_id: "A-1" });
    });
  });
}

contrato("memoria", async () => ({
  usuarios: new UsuariosEnMemoria(),
  sesiones: new SesionesEnMemoria(),
  propiedades: new PropiedadesEnMemoria(),
  loteos: new LoteosEnMemoria(),
  consultas: new ConsultasEnMemoria(),
}));

describe.skipIf(!URL_PRUEBA)("con Postgres + PostGIS", () => {
  let pool: Pool;
  beforeAll(async () => {
    pool = crearPool(URL_PRUEBA!);
    await migrar(pool, join(import.meta.dirname, "..", "migraciones"));
  });
  afterAll(() => pool?.end());

  contrato("postgres", async () => {
    await pool.query(
      "TRUNCATE usuarios, sesiones, propiedades, loteos, lotes, historial_lotes, consultas RESTART IDENTITY CASCADE",
    );
    return {
      usuarios: new UsuariosPostgres(pool),
      sesiones: new SesionesPostgres(pool),
      propiedades: new PropiedadesPostgres(pool),
      loteos: new LoteosPostgres(pool),
      consultas: new ConsultasPostgres(pool),
    };
  });

  it("migrar dos veces no vuelve a aplicar nada", async () => {
    expect(await migrar(pool, join(import.meta.dirname, "..", "migraciones"))).toEqual([]);
  });

  it("la base calcula la superficie del polígono (PostGIS)", async () => {
    const r = await pool.query<{ m2: number }>(
      "SELECT round(ST_Area(ST_GeomFromGeoJSON($1)::geography))::int AS m2",
      [JSON.stringify({ type: "Polygon", coordinates: anillo(0) })],
    );
    expect(r.rows[0]!.m2).toBeGreaterThan(500);
  });
});
