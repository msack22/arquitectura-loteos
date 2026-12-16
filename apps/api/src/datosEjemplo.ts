import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  ListaPropiedadesSchema,
  LoteoGeoJSONSchema,
  type EtapaClave,
  type UsuarioSesion,
} from "@asociados/shared";
import { sumarDias } from "./compartido/reloj.ts";
import type { GuardarContacto } from "./modulos/contactos/aplicacion/casosDeUso.ts";
import type { ImportarPlano } from "./modulos/loteos/aplicacion/casosDeUso.ts";
import type { RepositorioPropiedades } from "./modulos/propiedades/aplicacion/puertos.ts";
import type {
  AgregarHito,
  CambiarEtapa,
  CrearProyecto,
  RegistrarCobro,
} from "./modulos/proyectos/aplicacion/casosDeUso.ts";
import type { RepositorioIndices } from "./modulos/indices/aplicacion/puertos.ts";
import type {
  CambiarEstadoVersion,
  CrearPresupuesto,
  CrearVersion,
  GuardarVersion,
  VerVersion,
} from "./modulos/presupuestos/aplicacion/casosDeUso.ts";

/** Datos inventados del repo (apps/api/datos-ejemplo): sirven para desarrollo y para la copia de prueba. */
export const CARPETA_EJEMPLOS = join(import.meta.dirname, "..", "datos-ejemplo");

const SISTEMA: UsuarioSesion = { id: 1, nombre: "Datos de ejemplo", rol: "admin" };

/**
 * Carga las propiedades en orden de id (así conservan su número en una base vacía) y el plano de cada
 * loteo que tenga `loteos/<id>.geojson`.
 */
export async function cargarDatosEjemplo(propiedades: RepositorioPropiedades, importar: ImportarPlano) {
  const lista = ListaPropiedadesSchema.parse(
    JSON.parse(await readFile(join(CARPETA_EJEMPLOS, "propiedades.json"), "utf8")),
  ).sort((a, b) => a.id - b.id);
  for (const { id, ...datos } of lista) {
    const creada = await propiedades.crear(datos);
    if (creada.id !== id) throw new Error("Los datos de ejemplo se cargan solo en una base vacía.");
    if (datos.operacion !== "loteo") continue;
    const archivo = await readFile(join(CARPETA_EJEMPLOS, "loteos", `${id}.geojson`), "utf8").catch(
      () => null,
    );
    if (archivo) await importar.ejecutar(SISTEMA, id, LoteoGeoJSONSchema.parse(JSON.parse(archivo)));
  }
  return lista.length;
}

/**
 * Un proyecto inventado para ver el módulo de arquitectura funcionando sin base. El cliente es ficticio y no
 * tiene teléfono ni email: en el repo no hay datos de personas reales.
 */
export async function cargarProyectoEjemplo(
  proyectos: {
    crear: CrearProyecto;
    cambiarEtapa: CambiarEtapa;
    registrarCobro: RegistrarCobro;
    agregarHito: AgregarHito;
  },
  guardarContacto: GuardarContacto,
  hoy: string,
) {
  const dia = (n: number) => sumarDias(hoy, n);
  const cliente = await guardarContacto.ejecutar(SISTEMA, null, {
    tipo: "cliente",
    nombre: "Cliente de ejemplo",
    telefono: null,
    email: null,
    cuit: null,
    notas: "Contacto inventado para la demo.",
  });
  let p = await proyectos.crear.ejecutar(SISTEMA, {
    nombre: "Vivienda en Altos del Río",
    cliente_id: cliente.id,
    ubicacion: { tipo: "lote", propiedad_id: 1, lote_id: "M1-L05" },
    tipo_obra: "vivienda",
    superficie_m2: 140,
    estado: "activo",
    honorario_total: { monto: 12000, moneda: "USD" },
    notas: null,
  });
  const etapa = async (clave: EtapaClave, cambio: Record<string, unknown>) => {
    p = await proyectos.cambiarEtapa.ejecutar(SISTEMA, p.id, clave, { version: p.version, ...cambio });
  };
  await etapa("croquis", {
    estado: "terminada",
    inicio_el: dia(-75),
    fin_el: dia(-50),
    honorario: { tipo: "porcentaje", porcentaje: 10 },
  });
  await etapa("anteproyecto", {
    estado: "en_curso",
    inicio_el: dia(-48),
    fin_previsto_el: dia(12),
    honorario: { tipo: "porcentaje", porcentaje: 20 },
  });
  await etapa("documentacion", {
    fin_previsto_el: dia(60),
    honorario: { tipo: "porcentaje", porcentaje: 35 },
  });
  await etapa("direccion_obra", { honorario: { tipo: "porcentaje", porcentaje: 35 } });
  for (const [clave, monto, fecha] of [
    ["croquis", 1200, dia(-49)],
    ["anteproyecto", 1000, dia(-40)],
  ] as const) {
    p = await proyectos.registrarCobro.ejecutar(SISTEMA, p.id, {
      version: p.version,
      etapa: clave,
      fecha,
      monto,
      moneda: "USD",
      medio: "transferencia",
      nota: null,
    });
  }
  await proyectos.agregarHito.ejecutar(SISTEMA, p.id, {
    fecha: dia(-70),
    titulo: "Primera reunión en el terreno",
    detalle: "Programa de necesidades: 3 dormitorios, galería y quincho.",
  });
  await proyectos.agregarHito.ejecutar(SISTEMA, p.id, {
    fecha: dia(5),
    titulo: "Presentación del anteproyecto al cliente",
    detalle: null,
  });
}

/** AAAA-MM del mes que está `n` meses antes o después del de `hoy`. */
function mes(hoy: string, n: number) {
  const d = new Date(`${hoy.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/**
 * Un presupuesto inventado para el proyecto de ejemplo: la versión 1 enviada al cliente y una versión 2 con los
 * precios actualizados por el ICC. Los valores del índice y del tipo de cambio son inventados (no son los del
 * INDEC ni los del mercado): en el panel se cargan los reales.
 */
export async function cargarPresupuestoEjemplo(
  indices: RepositorioIndices,
  presupuestos: {
    crear: CrearPresupuesto;
    verVersion: VerVersion;
    guardarVersion: GuardarVersion;
    cambiarEstado: CambiarEstadoVersion;
    crearVersion: CrearVersion;
  },
  hoy: string,
) {
  for (const [n, valor] of [
    [-3, 100],
    [-2, 102.4],
    [-1, 104.9],
  ] as const) {
    await indices.guardarValor({ serie: "ICC", periodo: mes(hoy, n), valor }, SISTEMA.nombre);
  }
  await indices.guardarTipoCambio({ fecha: sumarDias(hoy, -30), ars_por_usd: 1000 }, SISTEMA.nombre);

  const p = await presupuestos.crear.ejecutar(SISTEMA, 1, {
    titulo: "Obra de la vivienda",
    moneda: "ARS",
    plantilla: "vivienda",
  });
  const v1 = await presupuestos.verVersion.ejecutar(SISTEMA, p.id, 1);
  const cantidad = { m2: 140, m3: 12, ml: 40, u: 10, kg: 100, gl: 1, h: 20 } as const;
  const guardada = await presupuestos.guardarVersion.ejecutar(SISTEMA, p.id, 1, {
    revision: v1.revision,
    moneda: "ARS",
    fecha: sumarDias(hoy, -30),
    tipo_cambio: { fecha: sumarDias(hoy, -30), ars_por_usd: 1000 },
    gastos_generales_pct: 15,
    iva_pct: 0,
    notas: "Presupuesto de ejemplo con precios inventados.",
    rubros: v1.rubros.map((r, ir) => ({
      ref: r.ref,
      nombre: r.nombre,
      items: r.items.map((i, ii) => ({
        ref: i.ref,
        descripcion: i.descripcion,
        unidad: i.unidad,
        cantidad: cantidad[i.unidad],
        precio_materiales: i.unidad === "gl" ? 900_000 : 6_000 + 1_500 * ((ir + ii) % 5),
        precio_mano_obra: i.unidad === "gl" ? 600_000 : 4_000 + 1_000 * ((ir * 2 + ii) % 4),
      })),
    })),
  });
  await presupuestos.cambiarEstado.ejecutar(SISTEMA, p.id, 1, {
    revision: guardada.revision,
    estado: "enviado",
    fecha: sumarDias(hoy, -25),
    nota: null,
  });
  await presupuestos.crearVersion.ejecutar(SISTEMA, p.id, {
    desde: 1,
    actualizacion: { tipo: "indice", serie: "ICC", desde: mes(hoy, -2), hasta: mes(hoy, -1) },
  });
}
