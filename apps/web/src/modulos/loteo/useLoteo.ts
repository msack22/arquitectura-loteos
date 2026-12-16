import { LoteoGeoJSONSchema } from "@asociados/shared";
import { useQuery } from "@tanstack/react-query";
import { obtenerJson } from "../../datos/consultas";

/** Lotes de un loteo (GeoJSON). En el Sprint 3 la URL pasa a la API. */
export function useLoteo(url: string) {
  return useQuery({
    queryKey: ["loteo", url],
    queryFn: ({ signal }) => obtenerJson(url, LoteoGeoJSONSchema, signal),
  });
}
