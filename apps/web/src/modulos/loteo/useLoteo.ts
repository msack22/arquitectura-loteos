import { LoteoGeoJSONSchema, rutaApiLoteo } from "@asociados/shared";
import { useQuery } from "@tanstack/react-query";
import { obtenerJson } from "../../datos/api";

/** Lotes de un loteo (GeoJSON) desde la API. */
export function useLoteo(propiedadId: number) {
  const url = rutaApiLoteo(propiedadId);
  return useQuery({
    queryKey: ["loteo", url],
    queryFn: ({ signal }) => obtenerJson(url, LoteoGeoJSONSchema, signal),
    staleTime: 60_000,
  });
}
