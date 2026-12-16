import { SesionSchema, type Credenciales, type Sesion } from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, ErrorApi, obtenerJson } from "./api";

export const CLAVE_SESION = ["sesion"] as const;

/** Sesión del panel: null si no hay (401). */
export function useSesion() {
  return useQuery({
    queryKey: CLAVE_SESION,
    queryFn: async ({ signal }): Promise<Sesion | null> => {
      try {
        return await obtenerJson("/api/auth/sesion", SesionSchema, signal);
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

export function useIngresar() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (c: Credenciales) => enviar("POST", "/api/auth/ingresar", undefined, c, SesionSchema),
    onSuccess: (sesion) => cliente.setQueryData(CLAVE_SESION, sesion),
  });
}

export function useSalir() {
  const cliente = useQueryClient();
  const csrf = useSesion().data?.csrf;
  return useMutation({
    mutationFn: () => enviar("POST", "/api/auth/salir", csrf, {}),
    onSettled: () => {
      // Se borran todos los datos del panel que quedaron en memoria.
      cliente.removeQueries({ predicate: (q) => q.queryKey[0] === "panel" });
      cliente.setQueryData(CLAVE_SESION, null);
    },
  });
}

/** Si una operación del panel responde 401 (sesión vencida), se vuelve a pedir la sesión y aparece el login. */
export function useAlVencerSesion() {
  const cliente = useQueryClient();
  return (e: unknown) => {
    if (e instanceof ErrorApi && (e.status === 401 || e.codigo === "csrf_invalido")) {
      void cliente.invalidateQueries({ queryKey: CLAVE_SESION });
    }
  };
}
