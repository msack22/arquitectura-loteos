import {
  CobrosAlquilerEnMemoria,
  CobrosAlquilerPostgres,
  ContratosEnMemoria,
  ContratosPostgres,
} from "../src/modulos/alquileres/infraestructura/repositorios.ts";
import {
  AccesosPortalEnMemoria,
  AccesosPortalPostgres,
} from "../src/modulos/portal/infraestructura/repositorios.ts";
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
import {
  ContactosEnMemoria,
  ContactosPostgres,
} from "../src/modulos/contactos/infraestructura/repositorios.ts";
import type { LoteGuardado } from "../src/modulos/loteos/dominio/lote.ts";
import { LoteosEnMemoria } from "../src/modulos/loteos/infraestructura/memoria.ts";
import { LoteosPostgres } from "../src/modulos/loteos/infraestructura/postgres.ts";
import { PropiedadesEnMemoria } from "../src/modulos/propiedades/infraestructura/memoria.ts";
import { PropiedadesPostgres } from "../src/modulos/propiedades/infraestructura/postgres.ts";
import { etapasIniciales } from "../src/modulos/proyectos/dominio/proyecto.ts";
import { HitosEnMemoria, ProyectosEnMemoria } from "../src/modulos/proyectos/infraestructura/memoria.ts";
import { IndicesEnMemoria, IndicesPostgres } from "../src/modulos/indices/infraestructura/repositorios.ts";
import { PresupuestosEnMemoria } from "../src/modulos/presupuestos/infraestructura/memoria.ts";
import { PresupuestosPostgres } from "../src/modulos/presupuestos/infraestructura/postgres.ts";
import { PlanosEnMemoria, PlanosPostgres } from "../src/modulos/planos/infraestructura/repositorios.ts";
import type { PlanoGuardado } from "../src/modulos/planos/dominio/plano.ts";
import type {
  AsientoSinNumero,
  PendienteGuardado,
  VisitaGuardada,
} from "../src/modulos/seguimiento/dominio/seguimiento.ts";
import {
  LibroObraEnMemoria,
  LibroObraPostgres,
  PendientesEnMemoria,
  PendientesPostgres,
  VisitasEnMemoria,
  VisitasPostgres,
} from "../src/modulos/seguimiento/infraestructura/repositorios.ts";
import type { TramiteGuardado } from "../src/modulos/tramites/dominio/tramite.ts";
import {
  PlantillasTramiteEnMemoria,
  TramitesEnMemoria,
} from "../src/modulos/tramites/infraestructura/memoria.ts";
import {
  PlantillasTramitePostgres,
  TramitesPostgres,
} from "../src/modulos/tramites/infraestructura/postgres.ts";
import type { VersionGuardada } from "../src/modulos/presupuestos/dominio/presupuesto.ts";
import { HitosPostgres, ProyectosPostgres } from "../src/modulos/proyectos/infraestructura/postgres.ts";
import type { CertificadoGuardado } from "../src/modulos/obra/dominio/certificado.ts";
import type { GastoGuardado } from "../src/modulos/obra/dominio/gasto.ts";
import { CertificadosEnMemoria, GastosEnMemoria } from "../src/modulos/obra/infraestructura/memoria.ts";
import { CertificadosPostgres, GastosPostgres } from "../src/modulos/obra/infraestructura/postgres.ts";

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

const datosLoteo = {
  nombre: "Loteo de prueba",
  localidad: "Gualeguaychú",
  altura_referencia_m: 30,
  panoramas: [{ id: "entrada", titulo: "Entrada", url: "/panoramas/entrada.jpg", lat: -33.01, lon: -58.57 }],
  calles: [
    {
      nombre: "San Blas",
      tipo: "comun" as const,
      puntos: [
        [-58.571, -33.011],
        [-58.569, -33.011],
      ] as [number, number][],
    },
  ],
  credito_calles: "Calles © colaboradores de OpenStreetMap",
  presentacion: { modo: "mapa" as const, video: null },
};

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

    it("loteos: guarda la presentación y la conserva al importar el plano", async () => {
      const p = await r.propiedades.crear(propiedad("Loteo", "loteo"));
      const video = "/api/archivos/videos/6f1b0f5e-9a7e-4c43-9a59-2a8b8f0f6c11.mp4";
      expect(await r.loteos.guardarPresentacion(p.id, { modo: "video", video })).toBe(false); // sin plano
      await r.loteos.importar(p.id, datosLoteo, [lote("A-1", 1)], []);
      expect(await r.loteos.guardarPresentacion(p.id, { modo: "video_y_mapa", video })).toBe(true);
      expect((await r.loteos.loteo(p.id))?.datos.presentacion).toEqual({ modo: "video_y_mapa", video });
      await r.loteos.importar(p.id, { ...datosLoteo, nombre: "Otro" }, [lote("A-1", 1)], []);
      expect((await r.loteos.loteo(p.id))?.datos.presentacion).toEqual({ modo: "video_y_mapa", video });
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

    it("contactos: crea, lee, actualiza y lista", async () => {
      const datos = {
        tipo: "cliente" as const,
        nombre: "Cliente de prueba",
        telefono: "0000 000000",
        email: "cliente@ejemplo.test",
        cuit: null,
        notas: null,
      };
      const c = await r.contactos.crear(datos);
      expect(c).toEqual({ ...datos, id: c.id });
      expect(await r.contactos.obtener(c.id)).toEqual(c);
      const editado = await r.contactos.actualizar(c.id, {
        ...datos,
        tipo: "proveedor",
        cuit: "00000000000",
      });
      expect(editado).toMatchObject({ id: c.id, tipo: "proveedor", cuit: "00000000000" });
      expect(await r.contactos.actualizar(99999, datos)).toBeNull();
      expect(await r.contactos.listar()).toEqual([editado]);
    });

    it("proyectos: crea con etapas, edita con versión y guarda etapas, cobros e hitos", async () => {
      const cliente = await r.contactos.crear({
        tipo: "cliente",
        nombre: "Cliente",
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      });
      const datos = {
        nombre: "Casa",
        cliente_id: cliente.id,
        ubicacion: { tipo: "direccion" as const, direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
        tipo_obra: "vivienda" as const,
        superficie_m2: 120.5,
        estado: "activo" as const,
        honorario_total: { monto: 10000, moneda: "USD" as const },
        notas: null,
      };
      const id = await r.proyectos.crear(datos, etapasIniciales(), "2026-12-01T12:00:00.000Z");
      const leido = (await r.proyectos.obtener(id))!;
      expect(leido.proyecto).toEqual({ ...datos, id, version: 1, creado_el: "2026-12-01T12:00:00.000Z" });
      expect(leido.etapas).toEqual(etapasIniciales());
      expect(leido.cobros).toEqual([]);
      expect(await r.proyectos.obtener(99999)).toBeNull();

      const enLote = { ...datos, ubicacion: { tipo: "lote" as const, propiedad_id: 1, lote_id: "M1-L01" } };
      expect(await r.proyectos.actualizar(id, 1, enLote)).toBe(true);
      expect(await r.proyectos.actualizar(id, 1, datos)).toBe(false); // versión vieja
      const etapa = {
        ...etapasIniciales()[0]!,
        estado: "terminada" as const,
        inicio_el: "2026-11-01",
        fin_el: "2026-11-20",
        honorario: { tipo: "porcentaje" as const, porcentaje: 12.5 },
      };
      expect(await r.proyectos.guardarEtapa(id, 2, etapa)).toBe(true);
      expect(await r.proyectos.guardarEtapa(id, 2, etapa)).toBe(false);
      const cobro = {
        etapa: "croquis" as const,
        fecha: "2026-11-21",
        monto: 1250.5,
        moneda: "USD" as const,
        medio: "transferencia" as const,
        nota: null,
        registrado_por: "Arquitectura",
      };
      expect(await r.proyectos.agregarCobro(id, 3, cobro)).toBe(true);
      expect(await r.proyectos.agregarCobro(id, 3, cobro)).toBe(false);

      const despues = (await r.proyectos.obtener(id))!;
      expect(despues.proyecto).toMatchObject({ version: 4, ubicacion: enLote.ubicacion });
      expect(despues.etapas[0]).toEqual(etapa);
      expect(despues.cobros).toEqual([{ ...cobro, id: despues.cobros[0]!.id }]);
      const lista = await r.proyectos.listar();
      expect(lista.map((x) => x.proyecto.id)).toEqual([id]);
      expect(lista[0]!.etapas[0]).toEqual(etapa);

      const cobroId = despues.cobros[0]!.id;
      expect(await r.proyectos.anularCobro(id, cobroId, "Admin", "2026-12-16T15:00:00.000Z")).toBe(true);
      expect(await r.proyectos.anularCobro(id, cobroId, "Admin", "2026-12-16T15:00:00.000Z")).toBe(false);
      expect((await r.proyectos.obtener(id))!.cobros).toEqual([]);

      const h2 = await r.hitos.agregar(id, {
        fecha: "2026-12-10",
        titulo: "Dos",
        detalle: null,
        registrado_por: "A",
      });
      const h1 = await r.hitos.agregar(id, {
        fecha: "2026-12-01",
        titulo: "Uno",
        detalle: "x",
        registrado_por: "A",
      });
      expect((await r.hitos.listar(id)).map((h) => h.titulo)).toEqual(["Uno", "Dos"]);
      expect(await r.hitos.borrar(id, h2.id)).toBe(true);
      expect(await r.hitos.borrar(id, h2.id)).toBe(false);
      expect(await r.hitos.listar(id)).toEqual([h1]);
    });

    it("índices: guarda, reemplaza, lista ordenado y borra", async () => {
      await r.indices.guardarValor({ serie: "ICC", periodo: "2026-11", valor: 104.9 }, "Persona");
      await r.indices.guardarValor({ serie: "ICC", periodo: "2026-10", valor: 102 }, "Persona");
      await r.indices.guardarValor({ serie: "ICC", periodo: "2026-10", valor: 102.4 }, "Persona");
      await r.indices.guardarValor({ serie: "CAC", periodo: "2026-10", valor: 9000 }, "Persona");
      await r.indices.guardarTipoCambio({ fecha: "2026-12-10", ars_por_usd: 1010.5 }, "Persona");
      await r.indices.guardarTipoCambio({ fecha: "2026-12-01", ars_por_usd: 1000 }, "Persona");
      expect(await r.indices.listar()).toEqual({
        valores: [
          { serie: "CAC", periodo: "2026-10", valor: 9000 },
          { serie: "ICC", periodo: "2026-10", valor: 102.4 },
          { serie: "ICC", periodo: "2026-11", valor: 104.9 },
        ],
        tipos_cambio: [
          { fecha: "2026-12-01", ars_por_usd: 1000 },
          { fecha: "2026-12-10", ars_por_usd: 1010.5 },
        ],
      });
      expect(await r.indices.borrarValor("CAC", "2026-10")).toBe(true);
      expect(await r.indices.borrarValor("CAC", "2026-10")).toBe(false);
      expect(await r.indices.borrarTipoCambio("2026-12-01")).toBe(true);
      expect(await r.indices.borrarTipoCambio("2026-12-01")).toBe(false);
      expect((await r.indices.listar()).valores).toHaveLength(2);
    });

    it("presupuestos: crea con versión, agrega versiones y guarda con revisión", async () => {
      const cliente = await r.contactos.crear({
        tipo: "cliente",
        nombre: "Cliente",
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      });
      const proyectoId = await r.proyectos.crear(
        {
          nombre: "Casa",
          cliente_id: cliente.id,
          ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
          tipo_obra: "vivienda",
          superficie_m2: null,
          estado: "activo",
          honorario_total: null,
          notas: null,
        },
        etapasIniciales(),
        "2026-12-01T12:00:00.000Z",
      );
      const v1: VersionGuardada = {
        numero: 1,
        revision: 1,
        estado: "borrador",
        moneda: "ARS",
        fecha: "2026-12-01",
        tipo_cambio: { fecha: "2026-11-30", ars_por_usd: 1000.5 },
        gastos_generales_pct: 15,
        iva_pct: 10.5,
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
                cantidad: 10.5,
                precio_materiales: 1000.25,
                precio_mano_obra: 500,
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
      };
      const id = await r.presupuestos.crear({
        proyecto_id: proyectoId,
        titulo: "Obra",
        creado_el: "2026-12-01T12:00:00.000Z",
        versiones: [v1],
      });
      const leido = await r.presupuestos.obtener(id);
      expect(leido).toEqual({
        id,
        proyecto_id: proyectoId,
        titulo: "Obra",
        creado_el: "2026-12-01T12:00:00.000Z",
        versiones: [v1],
      });
      expect(await r.presupuestos.obtener(99999)).toBeNull();

      const enviada = { ...v1, revision: 2, estado: "enviado" as const, enviada_el: "2026-12-02" };
      expect(await r.presupuestos.guardarVersion(id, 1, enviada)).toBe(true);
      expect(await r.presupuestos.guardarVersion(id, 1, enviada)).toBe(false); // revisión vieja

      const v2: VersionGuardada = {
        ...v1,
        numero: 2,
        tipo_cambio: null,
        origen: { desde: 1, actualizacion: { tipo: "porcentaje", porcentaje: 5 }, factor: 1.05 },
      };
      expect(await r.presupuestos.agregarVersion(id, v2)).toBe(true);
      expect(await r.presupuestos.agregarVersion(id, v2)).toBe(false); // ese número ya existe
      expect(await r.presupuestos.agregarVersion(99999, v2)).toBe(false);

      const lista = await r.presupuestos.listarDeProyecto(proyectoId);
      expect(lista).toHaveLength(1);
      expect(lista[0]!.versiones).toEqual([enviada, v2]);
      expect(await r.presupuestos.listarDeProyecto(99999)).toEqual([]);
    });
    /** Un proyecto con un presupuesto de una versión y un proveedor, para gastos y certificados. */
    async function presupuestoConProveedor() {
      const cliente = await r.contactos.crear({
        tipo: "cliente",
        nombre: "Cliente",
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      });
      const proveedor = await r.contactos.crear({
        tipo: "proveedor",
        nombre: "Corralón",
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      });
      const proyectoId = await r.proyectos.crear(
        {
          nombre: "Casa",
          cliente_id: cliente.id,
          ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
          tipo_obra: "vivienda",
          superficie_m2: null,
          estado: "activo",
          honorario_total: null,
          notas: null,
        },
        etapasIniciales(),
        "2026-12-01T12:00:00.000Z",
      );
      const id = await r.presupuestos.crear({
        proyecto_id: proyectoId,
        titulo: "Obra",
        creado_el: "2026-12-01T12:00:00.000Z",
        versiones: [
          {
            numero: 1,
            revision: 3,
            estado: "aprobado",
            moneda: "ARS",
            fecha: "2026-12-01",
            tipo_cambio: null,
            gastos_generales_pct: 0,
            iva_pct: 0,
            notas: null,
            rubros: [{ ref: "r1", nombre: "Mampostería", items: [] }],
            origen: null,
            creada_por: "Persona",
            creada_el: "2026-12-01T12:00:00.000Z",
            enviada_el: "2026-12-02",
            respondida_el: "2026-12-03",
            estado_nota: null,
            estado_por: "Persona",
          },
        ],
      });
      return { presupuestoId: id, proveedorId: proveedor.id };
    }

    it("gastos: agrega, lista y anula una sola vez", async () => {
      const { presupuestoId, proveedorId } = await presupuestoConProveedor();
      const gasto: Omit<GastoGuardado, "id"> = {
        presupuesto_id: presupuestoId,
        fecha: "2026-12-05",
        rubro_ref: "r1",
        rubro_nombre: "Mampostería",
        proveedor_id: proveedorId,
        descripcion: "Ladrillos",
        moneda: "USD",
        monto: 1250.75,
        tipo_cambio: { fecha: "2026-12-04", ars_por_usd: 1000.5 },
        comprobante: "0b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.pdf",
        cargado_por: "Persona",
        cargado_el: "2026-12-05T12:00:00.000Z",
        anulado: null,
      };
      const id = await r.gastos.agregar(gasto);
      const otro = await r.gastos.agregar({
        ...gasto,
        rubro_ref: null,
        rubro_nombre: null,
        proveedor_id: null,
        moneda: "ARS",
        tipo_cambio: null,
        comprobante: null,
      });
      expect(await r.gastos.obtener(id)).toEqual({ ...gasto, id });
      expect(await r.gastos.obtener(99999)).toBeNull();

      const anulado = { por: "Persona", el: "2026-12-06T12:00:00.000Z", motivo: "Cargado dos veces" };
      expect(await r.gastos.anular(otro, anulado)).toBe(true);
      expect(await r.gastos.anular(otro, anulado)).toBe(false);
      expect(await r.gastos.anular(99999, anulado)).toBe(false);
      const lista = await r.gastos.listar(presupuestoId);
      expect(lista.map((g) => g.id)).toEqual([id, otro]);
      expect(lista[1]!.anulado).toEqual(anulado);
      expect(await r.gastos.listar(99999)).toEqual([]);
    });

    it("certificados: un solo borrador, número único, guardar y borrar con revisión", async () => {
      const { presupuestoId } = await presupuestoConProveedor();
      const borrador: Omit<CertificadoGuardado, "id"> = {
        presupuesto_id: presupuestoId,
        numero: 1,
        version_numero: 1,
        revision: 1,
        estado: "borrador",
        fecha: "2026-12-10",
        avances: [{ rubro_ref: "r1", acumulado_pct: 25.5 }],
        fotos: ["0b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.jpg"],
        nota: null,
        creado_por: "Persona",
        creado_el: "2026-12-10T12:00:00.000Z",
        emitido_el: null,
        cobrado_el: null,
        estado_por: null,
      };
      const id = (await r.certificados.crear(borrador))!;
      expect(id).toBeGreaterThan(0);
      expect(await r.certificados.obtener(id)).toEqual({ ...borrador, id });
      // Otro borrador, o el mismo número: no.
      expect(await r.certificados.crear({ ...borrador, numero: 2 })).toBeNull();

      const emitido = { ...borrador, id, revision: 2, estado: "emitido" as const, emitido_el: "2026-12-11" };
      expect(await r.certificados.guardar(1, emitido)).toBe(true);
      expect(await r.certificados.guardar(1, emitido)).toBe(false); // revisión vieja
      expect(await r.certificados.crear({ ...borrador, numero: 1 })).toBeNull();

      const segundo = (await r.certificados.crear({ ...borrador, numero: 2 }))!;
      expect(segundo).not.toBeNull();
      expect((await r.certificados.listar(presupuestoId)).map((c) => c.numero)).toEqual([1, 2]);
      expect(await r.certificados.borrar(segundo, 5)).toBe(false);
      expect(await r.certificados.borrar(segundo, 1)).toBe(true);
      expect(await r.certificados.obtener(segundo)).toBeNull();
      expect(await r.certificados.listar(99999)).toEqual([]);
    });

    async function proyectoNuevo() {
      const cliente = await r.contactos.crear({
        tipo: "cliente",
        nombre: "Cliente",
        telefono: null,
        email: null,
        cuit: null,
        notas: null,
      });
      return r.proyectos.crear(
        {
          nombre: "Casa",
          cliente_id: cliente.id,
          ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
          tipo_obra: "vivienda",
          superficie_m2: null,
          estado: "activo",
          honorario_total: null,
          notas: null,
        },
        etapasIniciales(),
        "2026-12-01T12:00:00.000Z",
      );
    }

    it("plantillas de trámite: crea, lista por municipio y guarda con revisión", async () => {
      const base = {
        nombre: "Permiso",
        ente: "Obras Privadas",
        descripcion: null,
        requisitos: ["Planos", "Planillas"],
        vigencia_dias: 365,
        activa: true,
      };
      const g = await r.plantillasTramite.crear({ ...base, municipio: "Gualeguaychú" });
      const a = await r.plantillasTramite.crear({ ...base, municipio: "Concepción del Uruguay" });
      expect((await r.plantillasTramite.listar()).map((p) => p.id)).toEqual([a, g]);
      expect(await r.plantillasTramite.obtener(g)).toEqual({
        ...base,
        municipio: "Gualeguaychú",
        id: g,
        revision: 1,
      });
      expect(await r.plantillasTramite.guardar(g, 2, { ...base, municipio: "X" })).toBe(false);
      expect(
        await r.plantillasTramite.guardar(g, 1, { ...base, municipio: "Gualeguaychú", activa: false }),
      ).toBe(true);
      expect(await r.plantillasTramite.obtener(g)).toMatchObject({ activa: false, revision: 2 });
      expect(await r.plantillasTramite.obtener(9999)).toBeNull();
    });

    it("trámites: crea, guarda con revisión, lista los que vencen y borra", async () => {
      const proyectoId = await proyectoNuevo();
      const t: Omit<TramiteGuardado, "id"> = {
        proyecto_id: proyectoId,
        plantilla_id: null,
        revision: 1,
        municipio: "Gualeguaychú",
        nombre: "Permiso de obra",
        ente: "Obras Privadas",
        descripcion: null,
        vigencia_dias: 30,
        estado: "presentado",
        expediente: "EXP-1",
        presentado_el: "2026-12-01",
        vence_el: "2026-12-20",
        resuelto_el: null,
        tasa: { moneda: "ARS", monto: 150000.5 },
        tasa_pagada_el: "2026-12-02",
        requisitos: [{ texto: "Planos", listo: true }],
        documentos: ["0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf"],
        historial: [{ estado: "presentado", fecha: "2026-12-01", por: "Persona", nota: null }],
        nota: "Nota",
        creado_por: "Persona",
        creado_el: "2026-12-01T12:00:00.000Z",
      };
      const id = await r.tramites.crear(t);
      const cerrado = await r.tramites.crear({ ...t, estado: "aprobado", vence_el: "2026-12-10" });
      await r.tramites.crear({ ...t, vence_el: "2027-03-01" });
      expect(await r.tramites.obtener(id)).toEqual({ ...t, id });
      expect((await r.tramites.listarDeProyecto(proyectoId)).length).toBe(3);
      expect((await r.tramites.listarPorVencer("2026-12-31")).map((x) => x.id)).toEqual([id]);
      expect(cerrado).toBeGreaterThan(id);

      const editado = { ...t, id, revision: 2, estado: "observado" as const, tasa: null, vence_el: null };
      expect(await r.tramites.guardar(5, editado)).toBe(false);
      expect(await r.tramites.guardar(1, editado)).toBe(true);
      expect(await r.tramites.obtener(id)).toEqual(editado);
      expect(await r.tramites.listarPorVencer("2026-12-31")).toEqual([]);
      expect(await r.tramites.borrar(id, 1)).toBe(false);
      expect(await r.tramites.borrar(id, 2)).toBe(true);
      expect(await r.tramites.obtener(id)).toBeNull();
    });

    it("planos: crea con su versión, guarda versiones con revisión", async () => {
      const proyectoId = await proyectoNuevo();
      const version = {
        numero: 1,
        archivo: "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf",
        estado: "borrador" as const,
        nota: null,
        subida_por: "Persona",
        subida_el: "2026-12-01T12:00:00.000Z",
        estado_el: null,
        estado_por: null,
      };
      const p: Omit<PlanoGuardado, "id"> = {
        proyecto_id: proyectoId,
        revision: 1,
        nombre: "Planta baja",
        categoria: "arquitectura",
        versiones: [version],
        creado_por: "Persona",
        creado_el: "2026-12-01T12:00:00.000Z",
      };
      const id = await r.planos.crear(p);
      expect(await r.planos.obtener(id)).toEqual({ ...p, id });
      const nuevo: PlanoGuardado = {
        ...p,
        id,
        revision: 2,
        versiones: [
          { ...version, estado: "visado", estado_el: "2026-12-05", estado_por: "Persona" },
          { ...version, numero: 2, archivo: "1b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf" },
        ],
      };
      expect(await r.planos.guardar(3, nuevo)).toBe(false);
      expect(await r.planos.guardar(1, nuevo)).toBe(true);
      expect(await r.planos.obtener(id)).toEqual(nuevo);
      expect((await r.planos.listarDeProyecto(proyectoId)).map((x) => x.id)).toEqual([id]);
      expect(await r.planos.listarDeProyecto(99999)).toEqual([]);
    });

    it("visitas: guardan ubicación y fotos, se ordenan de la más nueva a la más vieja", async () => {
      const proyectoId = await proyectoNuevo();
      const base: Omit<VisitaGuardada, "id"> = {
        proyecto_id: proyectoId,
        revision: 1,
        fecha: "2026-12-01",
        observaciones: "Hormigonado de platea",
        ubicacion: { lat: -33.01, lon: -58.57, precision_m: 12 },
        fotos: [{ archivo: "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.jpg", nota: "Armadura" }],
        visible_cliente: true,
        cargada_por: "Persona",
        cargada_el: "2026-12-01T12:00:00.000Z",
      };
      const vieja = await r.visitas.crear(base);
      const nueva = await r.visitas.crear({ ...base, fecha: "2026-12-05", ubicacion: null, fotos: [] });
      expect(await r.visitas.obtener(vieja)).toEqual({ ...base, id: vieja });
      expect((await r.visitas.listarDeProyecto(proyectoId)).map((v) => v.id)).toEqual([nueva, vieja]);
      const editada = {
        ...base,
        id: vieja,
        revision: 2,
        observaciones: "Platea lista",
        visible_cliente: false,
      };
      expect(await r.visitas.guardar(2, editada)).toBe(false);
      expect(await r.visitas.guardar(1, editada)).toBe(true);
      expect(await r.visitas.obtener(vieja)).toEqual(editada);
      expect(await r.visitas.borrar(vieja, 1)).toBe(false);
      expect(await r.visitas.borrar(vieja, 2)).toBe(true);
      expect(await r.visitas.obtener(vieja)).toBeNull();
    });

    it("libro de obra: numera por proyecto y tipo, y anula una sola vez", async () => {
      const proyectoId = await proyectoNuevo();
      const otro = await proyectoNuevo();
      const asiento = (tipo: AsientoSinNumero["tipo"], proyecto = proyectoId): AsientoSinNumero => ({
        proyecto_id: proyecto,
        tipo,
        fecha: "2026-12-02",
        asunto: "Replanteo",
        texto: "Se replantea el eje 3.",
        emitido_por: "Persona",
        emitido_el: "2026-12-02T12:00:00.000Z",
        anulacion: null,
      });
      expect((await r.libroObra.crear(asiento("orden_servicio"))).numero).toBe(1);
      expect((await r.libroObra.crear(asiento("orden_servicio"))).numero).toBe(2);
      expect((await r.libroObra.crear(asiento("nota_pedido"))).numero).toBe(1);
      expect((await r.libroObra.crear(asiento("orden_servicio", otro))).numero).toBe(1);
      const { id } = await r.libroObra.crear(asiento("nota_pedido"));
      const leido = (await r.libroObra.obtener(id))!;
      expect(leido).toEqual({ ...asiento("nota_pedido"), id, numero: 2 });
      expect((await r.libroObra.listarDeProyecto(proyectoId)).map((a) => `${a.tipo}:${a.numero}`)).toEqual([
        "nota_pedido:1",
        "nota_pedido:2",
        "orden_servicio:1",
        "orden_servicio:2",
      ]);
      const anulado = {
        ...leido,
        anulacion: { por: "Persona", el: "2026-12-03T12:00:00.000Z", motivo: "Duplicada" },
      };
      expect(await r.libroObra.anular(anulado)).toBe(true);
      expect(await r.libroObra.anular(anulado)).toBe(false);
      expect(await r.libroObra.obtener(id)).toEqual(anulado);
    });

    it("pendientes: guardan responsable, vencimiento y quién lo resolvió", async () => {
      const proyectoId = await proyectoNuevo();
      const p: Omit<PendienteGuardado, "id"> = {
        proyecto_id: proyectoId,
        revision: 1,
        texto: "Pedir medidor de luz",
        responsable: "Cliente",
        vence_el: "2026-12-20",
        hecho: null,
        creado_por: "Persona",
        creado_el: "2026-12-01T12:00:00.000Z",
      };
      const id = await r.pendientes.crear(p);
      expect(await r.pendientes.obtener(id)).toEqual({ ...p, id });
      const hecho = { ...p, id, revision: 2, hecho: { el: "2026-12-04", por: "Persona" } };
      expect(await r.pendientes.guardar(1, hecho)).toBe(true);
      expect(await r.pendientes.guardar(1, hecho)).toBe(false);
      expect(await r.pendientes.listarDeProyecto(proyectoId)).toEqual([hecho]);
      expect(await r.pendientes.borrar(id, 2)).toBe(true);
      expect(await r.pendientes.listarDeProyecto(proyectoId)).toEqual([]);
    });

    it("accesos al portal: uno por proyecto, se busca por hash y se revoca", async () => {
      const proyectoId = await proyectoNuevo();
      const acceso = {
        proyecto_id: proyectoId,
        token_hash: "a".repeat(64),
        creado_el: "2026-12-01T12:00:00.000Z",
        creado_por: "Persona",
      };
      expect(await r.accesosPortal.delProyecto(proyectoId)).toBeNull();
      await r.accesosPortal.guardar(acceso);
      expect(await r.accesosPortal.porHash("a".repeat(64))).toEqual(acceso);
      const nuevo = { ...acceso, token_hash: "b".repeat(64), creado_el: "2026-12-02T12:00:00.000Z" };
      await r.accesosPortal.guardar(nuevo);
      expect(await r.accesosPortal.porHash("a".repeat(64))).toBeNull();
      expect(await r.accesosPortal.delProyecto(proyectoId)).toEqual(nuevo);
      expect(await r.accesosPortal.revocar(proyectoId)).toBe(true);
      expect(await r.accesosPortal.revocar(proyectoId)).toBe(false);
      expect(await r.accesosPortal.porHash("b".repeat(64))).toBeNull();
    });

    it("contratos de alquiler: revisión, jsonb validado y un cobro por mes", async () => {
      const contrato = {
        revision: 1,
        datos: {
          propiedad_id: null,
          inmueble: "Calle Falsa 123",
          locador: { nombre: "Locador", telefono: null, email: null },
          locatario: { nombre: "Locataria", telefono: "000 0000-0000", email: null },
          garante: { nombre: "Garante", telefono: null, email: "garante@ejemplo.test" },
          inicio_el: "2026-01-01",
          fin_el: "2028-12-31",
          moneda: "ARS" as const,
          monto_inicial: 100000,
          dia_de_pago: 10,
          regimen: "dnu_70_2023" as const,
          ajuste: { indice: "IPC" as const, frecuencia_meses: 3, atraso_meses: 2 },
          notas: null,
        },
        rescision: null,
        creado_por: "Persona",
        creado_el: "2026-12-01T12:00:00.000Z",
      };
      const id = await r.contratosAlquiler.crear(contrato);
      const otro = await r.contratosAlquiler.crear({
        ...contrato,
        datos: { ...contrato.datos, inmueble: "Otra" },
      });
      expect(await r.contratosAlquiler.obtener(id)).toEqual({ ...contrato, id });
      expect((await r.contratosAlquiler.listar()).map((c) => c.id)).toEqual([otro, id]);
      const rescindido = {
        ...contrato,
        id,
        revision: 2,
        rescision: { fecha: "2027-06-01", motivo: "Acuerdo", por: "Persona" },
      };
      expect(await r.contratosAlquiler.guardar(1, rescindido)).toBe(true);
      expect(await r.contratosAlquiler.guardar(1, rescindido)).toBe(false);
      expect(await r.contratosAlquiler.obtener(id)).toEqual(rescindido);

      const cobro = {
        contrato_id: id,
        periodo: "2026-02",
        fecha: "2026-02-08",
        monto: 100000,
        medio: "efectivo" as const,
        nota: null,
        registrado_por: "Persona",
        registrado_el: "2026-02-08T12:00:00.000Z",
      };
      const c2 = await r.cobrosAlquiler.crear(cobro);
      const c1 = await r.cobrosAlquiler.crear({ ...cobro, periodo: "2026-01", nota: "Tarde" });
      expect(c2).not.toBeNull();
      expect(await r.cobrosAlquiler.crear(cobro)).toBeNull();
      expect((await r.cobrosAlquiler.delContrato(id)).map((c) => c.periodo)).toEqual(["2026-01", "2026-02"]);
      expect(await r.cobrosAlquiler.obtener(c1!)).toEqual({
        ...cobro,
        periodo: "2026-01",
        nota: "Tarde",
        id: c1,
      });
      expect(await r.cobrosAlquiler.delContrato(otro)).toEqual([]);
      expect(await r.cobrosAlquiler.todos()).toHaveLength(2);
      expect(await r.cobrosAlquiler.borrar(c1!)).toBe(true);
      expect(await r.cobrosAlquiler.borrar(c1!)).toBe(false);
      expect(await r.contratosAlquiler.borrar(otro, 1)).toBe(true);
      expect(await r.contratosAlquiler.obtener(otro)).toBeNull();
    });
  });
}

contrato("memoria", async () => ({
  usuarios: new UsuariosEnMemoria(),
  sesiones: new SesionesEnMemoria(),
  propiedades: new PropiedadesEnMemoria(),
  loteos: new LoteosEnMemoria(),
  consultas: new ConsultasEnMemoria(),
  contactos: new ContactosEnMemoria(),
  proyectos: new ProyectosEnMemoria(),
  hitos: new HitosEnMemoria(),
  indices: new IndicesEnMemoria(),
  presupuestos: new PresupuestosEnMemoria(),
  gastos: new GastosEnMemoria(),
  certificados: new CertificadosEnMemoria(),
  plantillasTramite: new PlantillasTramiteEnMemoria(),
  tramites: new TramitesEnMemoria(),
  planos: new PlanosEnMemoria(),
  visitas: new VisitasEnMemoria(),
  libroObra: new LibroObraEnMemoria(),
  pendientes: new PendientesEnMemoria(),
  accesosPortal: new AccesosPortalEnMemoria(),
  contratosAlquiler: new ContratosEnMemoria(),
  cobrosAlquiler: new CobrosAlquilerEnMemoria(),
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
      `TRUNCATE usuarios, sesiones, propiedades, loteos, lotes, historial_lotes, consultas, contactos, proyectos,
       etapas_proyecto, cobros_honorarios, hitos_proyecto, indices, tipos_cambio, presupuestos,
       presupuesto_versiones, gastos, certificados, plantillas_tramite, tramites, planos, visitas, asientos_obra,
       pendientes, accesos_portal, contratos_alquiler, cobros_alquiler RESTART IDENTITY CASCADE`,
    );
    return {
      usuarios: new UsuariosPostgres(pool),
      sesiones: new SesionesPostgres(pool),
      propiedades: new PropiedadesPostgres(pool),
      loteos: new LoteosPostgres(pool),
      consultas: new ConsultasPostgres(pool),
      contactos: new ContactosPostgres(pool),
      proyectos: new ProyectosPostgres(pool),
      hitos: new HitosPostgres(pool),
      indices: new IndicesPostgres(pool),
      presupuestos: new PresupuestosPostgres(pool),
      gastos: new GastosPostgres(pool),
      certificados: new CertificadosPostgres(pool),
      plantillasTramite: new PlantillasTramitePostgres(pool),
      tramites: new TramitesPostgres(pool),
      planos: new PlanosPostgres(pool),
      visitas: new VisitasPostgres(pool),
      libroObra: new LibroObraPostgres(pool),
      pendientes: new PendientesPostgres(pool),
      accesosPortal: new AccesosPortalPostgres(pool),
      contratosAlquiler: new ContratosPostgres(pool),
      cobrosAlquiler: new CobrosAlquilerPostgres(pool),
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
