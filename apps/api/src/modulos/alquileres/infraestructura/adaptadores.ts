import type { RepositorioIndices } from "../../indices/aplicacion/puertos.ts";
import type { RepositorioPropiedades } from "../../propiedades/aplicacion/puertos.ts";
import type { FuenteIndicesAlquiler, PropiedadesDelAlquiler } from "../aplicacion/puertos.ts";

/** Los valores del ICL y el IPC cargados en el panel, para buscarlos por serie y mes. */
export function indicesParaAlquileres(indices: RepositorioIndices): FuenteIndicesAlquiler {
  return {
    async valores() {
      const { valores } = await indices.listar();
      const mapa = new Map(valores.map((v) => [`${v.serie}|${v.periodo}`, v.valor]));
      return (serie, periodo) => mapa.get(`${serie}|${periodo}`);
    },
  };
}

export function propiedadesParaAlquileres(propiedades: RepositorioPropiedades): PropiedadesDelAlquiler {
  return { existe: async (id) => (await propiedades.obtener(id)) !== null };
}
