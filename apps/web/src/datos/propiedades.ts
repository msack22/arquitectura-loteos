import { ListaPropiedadesSchema, type Propiedad } from "@asociados/shared";
import { useQuery } from "@tanstack/react-query";
import { obtenerJson } from "./api";

export const CLAVE_PROPIEDADES = ["propiedades"] as const;

export function usePropiedades() {
  return useQuery({
    queryKey: CLAVE_PROPIEDADES,
    queryFn: ({ signal }) => obtenerJson("/api/propiedades", ListaPropiedadesSchema, signal),
  });
}

export function usePropiedad(id: number | null) {
  const consulta = usePropiedades();
  const propiedad: Propiedad | undefined = consulta.data?.find((p) => p.id === id);
  return { ...consulta, propiedad };
}
