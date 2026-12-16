import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ListaPropiedadesSchema, LoteoGeoJSONSchema, type UsuarioSesion } from "@asociados/shared";
import type { ImportarPlano } from "./modulos/loteos/aplicacion/casosDeUso.ts";
import type { RepositorioPropiedades } from "./modulos/propiedades/aplicacion/puertos.ts";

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
