import { ListaPropiedadesSchema, type Propiedad } from "@asociados/shared";
import { useQuery } from "@tanstack/react-query";
import { obtenerJson } from "./consultas";

/** Hasta el Sprint 3 las propiedades son ejemplos en public/; después vienen de GET /api/propiedades. */
const URL_PROPIEDADES = "/propiedades.json";

export function usePropiedades() {
  return useQuery({
    queryKey: ["propiedades"],
    queryFn: ({ signal }) => obtenerJson(URL_PROPIEDADES, ListaPropiedadesSchema, signal),
  });
}

export function usePropiedad(id: number | null) {
  const consulta = usePropiedades();
  const propiedad: Propiedad | undefined = consulta.data?.find((p) => p.id === id);
  return { ...consulta, propiedad };
}
