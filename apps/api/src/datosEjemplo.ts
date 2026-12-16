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
