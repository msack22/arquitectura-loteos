import {
  AccesoPortalCreadoSchema,
  AccesoPortalSchema,
  PortalClienteSchema,
  TOKEN_PORTAL,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

const clave = (proyectoId: number) => ["panel", "proyectos", proyectoId, "portal"] as const;

/** Panel: si el proyecto tiene enlace activo (el token no se puede volver a leer). */
export const useAccesoPortal = (proyectoId: number) =>
  useQuery({
    queryKey: clave(proyectoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/proyectos/${proyectoId}/portal`, AccesoPortalSchema, signal),
  });

function useCambioAcceso<R>(proyectoId: number, pedido: (csrf: string | undefined) => Promise<R>) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: () => pedido(csrf),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: clave(proyectoId) }),
    onError: alVencer,
  });
}

/** Genera un enlace nuevo (reemplaza al anterior). La respuesta trae el token: es la única vez. */
export const useGenerarAccesoPortal = (proyectoId: number) =>
  useCambioAcceso(proyectoId, (csrf) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/portal`, csrf, undefined, AccesoPortalCreadoSchema),
  );

export const useRevocarAccesoPortal = (proyectoId: number) =>
  useCambioAcceso(proyectoId, (csrf) =>
    enviar("DELETE", `/api/panel/proyectos/${proyectoId}/portal`, csrf, undefined),
  );

/** Público: lo que ve el cliente con su enlace. Un token mal formado ni se pregunta. */
export const usePortal = (token: string) =>
  useQuery({
    queryKey: ["portal", token],
    queryFn: ({ signal }) => obtenerJson(`/api/portal/${token}`, PortalClienteSchema, signal),
    enabled: TOKEN_PORTAL.test(token),
    retry: false,
  });
