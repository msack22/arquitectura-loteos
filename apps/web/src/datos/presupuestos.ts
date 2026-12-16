import {
  ComparacionSchema,
  IndicesSchema,
  ListaPresupuestosSchema,
  PresupuestoSchema,
  VersionDetalleSchema,
  type CambioEstadoVersion,
  type ContenidoVersion,
  type NuevaVersion,
  type NuevoPresupuesto,
  type SerieIndice,
  type VersionDetalle,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

/** Cuelgan de "panel": al salir se borran junto con el resto. */
const claves = {
  delProyecto: (proyectoId: number) => ["panel", "proyectos", proyectoId, "presupuestos"] as const,
  linea: (proyectoId: number) => ["panel", "proyectos", proyectoId, "linea"] as const,
  presupuesto: (id: number) => ["panel", "presupuestos", id] as const,
  version: (id: number, numero: number) => ["panel", "presupuestos", id, "version", numero] as const,
  comparar: (id: number, a: number, b: number) => ["panel", "presupuestos", id, "comparar", a, b] as const,
  indices: ["panel", "indices"] as const,
};
const URL = "/api/panel/presupuestos";

export function usePresupuestosDelProyecto(proyectoId: number) {
  return useQuery({
    queryKey: claves.delProyecto(proyectoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/proyectos/${proyectoId}/presupuestos`, ListaPresupuestosSchema, signal),
    staleTime: 0,
  });
}

export function usePresupuesto(id: number) {
  return useQuery({
    queryKey: claves.presupuesto(id),
    queryFn: ({ signal }) => obtenerJson(`${URL}/${id}`, PresupuestoSchema, signal),
    staleTime: 0,
  });
}

export function useVersion(id: number, numero: number | null) {
  return useQuery({
    queryKey: claves.version(id, numero ?? 0),
    queryFn: ({ signal }) => obtenerJson(`${URL}/${id}/versiones/${numero}`, VersionDetalleSchema, signal),
    enabled: numero !== null,
    staleTime: 0,
  });
}

export function useComparacion(id: number, a: number | null, b: number) {
  return useQuery({
    queryKey: claves.comparar(id, a ?? 0, b),
    queryFn: ({ signal }) => obtenerJson(`${URL}/${id}/comparar?a=${a}&b=${b}`, ComparacionSchema, signal),
    enabled: a !== null && a !== b,
    staleTime: 0,
  });
}

export const urlPdf = (id: number, numero: number) => `${URL}/${id}/versiones/${numero}/pdf`;

export function useCrearPresupuesto(proyectoId: number) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (datos: NuevoPresupuesto) =>
      enviar("POST", `/api/panel/proyectos/${proyectoId}/presupuestos`, csrf, datos, PresupuestoSchema),
    onSuccess: (p) => {
      cliente.setQueryData(claves.presupuesto(p.id), p);
      void cliente.invalidateQueries({ queryKey: claves.delProyecto(proyectoId) });
    },
    onError: alVencer,
  });
}

/**
 * Los cambios de una versión devuelven la versión actualizada: se guarda tal cual y se refresca lo que la
 * muestra resumida (el presupuesto, el listado del proyecto, las comparaciones y la línea de tiempo).
 */
function useCambioVersion<E>(
  id: number,
  proyectoId: number,
  pedido: (csrf: string | undefined, entrada: E) => Promise<VersionDetalle>,
) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (v) => {
      cliente.setQueryData(claves.version(id, v.numero), v);
      void cliente.invalidateQueries({ queryKey: claves.presupuesto(id), exact: true });
      void cliente.invalidateQueries({ queryKey: [...claves.presupuesto(id), "comparar"] });
      void cliente.invalidateQueries({ queryKey: claves.delProyecto(proyectoId) });
      void cliente.invalidateQueries({ queryKey: claves.linea(proyectoId) });
    },
    onError: alVencer,
  });
}

export const useGuardarVersion = (id: number, proyectoId: number, numero: number) =>
  useCambioVersion(id, proyectoId, (csrf, datos: ContenidoVersion & { revision: number }) =>
    enviar("PUT", `${URL}/${id}/versiones/${numero}`, csrf, datos, VersionDetalleSchema),
  );

export const useCambiarEstadoVersion = (id: number, proyectoId: number, numero: number) =>
  useCambioVersion(id, proyectoId, (csrf, cambio: CambioEstadoVersion) =>
    enviar("POST", `${URL}/${id}/versiones/${numero}/estado`, csrf, cambio, VersionDetalleSchema),
  );

export const useCrearVersion = (id: number, proyectoId: number) =>
  useCambioVersion(id, proyectoId, (csrf, datos: NuevaVersion) =>
    enviar("POST", `${URL}/${id}/versiones`, csrf, datos, VersionDetalleSchema),
  );

// ---------------------------------------------------------------------------
// Índices y tipos de cambio

export function useIndices() {
  return useQuery({
    queryKey: claves.indices,
    queryFn: ({ signal }) => obtenerJson("/api/panel/indices", IndicesSchema, signal),
    staleTime: 0,
  });
}

function useCambioIndices<E>(pedido: (csrf: string | undefined, entrada: E) => Promise<unknown>) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (indices) => cliente.setQueryData(claves.indices, indices),
    onError: alVencer,
  });
}

export const useGuardarIndice = () =>
  useCambioIndices((csrf, v: { serie: SerieIndice; periodo: string; valor: number }) =>
    enviar("PUT", `/api/panel/indices/${v.serie}/${v.periodo}`, csrf, { valor: v.valor }, IndicesSchema),
  );

export const useBorrarIndice = () =>
  useCambioIndices((csrf, v: { serie: SerieIndice; periodo: string }) =>
    enviar("DELETE", `/api/panel/indices/${v.serie}/${v.periodo}`, csrf, undefined, IndicesSchema),
  );

export const useGuardarTipoCambio = () =>
  useCambioIndices((csrf, t: { fecha: string; ars_por_usd: number }) =>
    enviar(
      "PUT",
      `/api/panel/tipos-de-cambio/${t.fecha}`,
      csrf,
      { ars_por_usd: t.ars_por_usd },
      IndicesSchema,
    ),
  );

export const useBorrarTipoCambio = () =>
  useCambioIndices((csrf, fecha: string) =>
    enviar("DELETE", `/api/panel/tipos-de-cambio/${fecha}`, csrf, undefined, IndicesSchema),
  );
