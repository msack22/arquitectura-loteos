import {
  PlantillasTramiteSchema,
  PlantillaTramiteSchema,
  TramiteSchema,
  TramitesResumenSchema,
  type CambioEstadoTramite,
  type GuardarTramite,
  type NuevoTramite,
  type PlantillaTramite,
  type PlantillaTramiteEntrada,
  type Tramite,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

/** Cuelgan de "panel": al salir se borran junto con el resto. */
const claves = {
  vencimientos: ["panel", "vencimientos"] as const,
  plantillas: ["panel", "plantillas-tramite"] as const,
  delProyecto: (proyectoId: number) => ["panel", "proyectos", proyectoId, "tramites"] as const,
  linea: (proyectoId: number) => ["panel", "proyectos", proyectoId, "linea"] as const,
  tramite: (id: number) => ["panel", "tramites", id] as const,
};

/** Los avisos del panel (el contador del menú). Se refrescan cada 5 minutos mientras el panel está abierto. */
export function useVencimientos(activo = true) {
  return useQuery({
    queryKey: claves.vencimientos,
    queryFn: ({ signal }) => obtenerJson("/api/panel/vencimientos", TramitesResumenSchema, signal),
    enabled: activo,
    refetchInterval: 5 * 60_000,
  });
}

export function usePlantillasTramite() {
  return useQuery({
    queryKey: claves.plantillas,
    queryFn: ({ signal }) => obtenerJson("/api/panel/plantillas-tramite", PlantillasTramiteSchema, signal),
  });
}

export function useTramitesDelProyecto(proyectoId: number) {
  return useQuery({
    queryKey: claves.delProyecto(proyectoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/proyectos/${proyectoId}/tramites`, TramitesResumenSchema, signal),
  });
}

export function useTramite(id: number | null) {
  return useQuery({
    queryKey: claves.tramite(id ?? 0),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/tramites/${id}`, TramiteSchema, signal),
    enabled: id !== null,
    staleTime: 0,
  });
}

/** Después de un cambio: el detalle queda con lo que devolvió la API; listas, avisos y línea de tiempo se recargan. */
function useCambioTramite<E, R extends Tramite | void>(
  proyectoId: number,
  pedido: (csrf: string | undefined, entrada: E) => Promise<R>,
) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (t) => {
      if (t) cliente.setQueryData(claves.tramite(t.id), t);
      void cliente.invalidateQueries({ queryKey: claves.delProyecto(proyectoId) });
      void cliente.invalidateQueries({ queryKey: claves.linea(proyectoId) });
      void cliente.invalidateQueries({ queryKey: claves.vencimientos });
    },
    onError: alVencer,
  });
}

export const useCrearTramite = (proyectoId: number) =>
  useCambioTramite(proyectoId, (csrf, datos: NuevoTramite) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/tramites`, csrf, datos, TramiteSchema),
  );

export const useGuardarTramite = (proyectoId: number, id: number) =>
  useCambioTramite(proyectoId, (csrf, datos: GuardarTramite) =>
    enviar("PUT", `/api/panel/tramites/${id}`, csrf, datos, TramiteSchema),
  );

export const useCambiarEstadoTramite = (proyectoId: number, id: number) =>
  useCambioTramite(proyectoId, (csrf, cambio: CambioEstadoTramite) =>
    enviar("POST", `/api/panel/tramites/${id}/estado`, csrf, cambio, TramiteSchema),
  );

export const useBorrarTramite = (proyectoId: number) =>
  useCambioTramite(proyectoId, (csrf, id: number) =>
    enviar<void>("DELETE", `/api/panel/tramites/${id}`, csrf, undefined),
  );

function useCambioPlantillas<E, R>(pedido: (csrf: string | undefined, entrada: E) => Promise<R>) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: claves.plantillas }),
    onError: alVencer,
  });
}

export const useCargarPlantillasIniciales = () =>
  useCambioPlantillas<void, PlantillaTramite[]>((csrf) =>
    enviar("POST", "/api/panel/plantillas-tramite/iniciales", csrf, undefined, PlantillasTramiteSchema),
  );

/** Alta (sin id) o edición (con id y la revisión leída). */
export const useGuardarPlantilla = () =>
  useCambioPlantillas((csrf, p: { id: number | null; revision: number; datos: PlantillaTramiteEntrada }) =>
    p.id === null
      ? enviar("POST", "/api/panel/plantillas-tramite", csrf, p.datos, PlantillaTramiteSchema)
      : enviar(
          "PUT",
          `/api/panel/plantillas-tramite/${p.id}`,
          csrf,
          { ...p.datos, revision: p.revision },
          PlantillaTramiteSchema,
        ),
  );
