import {
  AlquileresSchema,
  DetalleContratoSchema,
  type DatosContrato,
  type NuevoCobroAlquiler,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

const CLAVE = ["panel", "alquileres"] as const;
const URL = "/api/panel/alquileres";

/** Los contratos con sus avisos. `activo` en false no pregunta (el contador del menú, para quien no ve alquileres). */
export const useAlquileres = (activo = true) =>
  useQuery({
    queryKey: CLAVE,
    queryFn: ({ signal }) => obtenerJson(URL, AlquileresSchema, signal),
    enabled: activo,
  });

export const useContrato = (id: number | null) =>
  useQuery({
    queryKey: [...CLAVE, id],
    queryFn: ({ signal }) => obtenerJson(`${URL}/${id}`, DetalleContratoSchema, signal),
    enabled: id !== null,
  });

/** Cualquier cambio vuelve a pedir la lista (los avisos dependen de todo). */
function useCambio<E, R>(pedido: (csrf: string | undefined, entrada: E) => Promise<R>) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: () => void cliente.invalidateQueries({ queryKey: CLAVE }),
    onError: alVencer,
  });
}

export const useCrearContrato = () =>
  useCambio((csrf, datos: DatosContrato) => enviar("POST", URL, csrf, datos, DetalleContratoSchema));

export const useGuardarContrato = (id: number) =>
  useCambio((csrf, e: { revision: number; contrato: DatosContrato }) =>
    enviar("PUT", `${URL}/${id}`, csrf, e, DetalleContratoSchema),
  );

export const useRescindirContrato = (id: number) =>
  useCambio((csrf, e: { revision: number; fecha: string; motivo: string }) =>
    enviar("POST", `${URL}/${id}/rescindir`, csrf, e, DetalleContratoSchema),
  );

export const useBorrarContrato = (id: number) =>
  useCambio((csrf) => enviar("DELETE", `${URL}/${id}`, csrf, undefined));

export const useRegistrarCobroAlquiler = (id: number) =>
  useCambio((csrf, cobro: NuevoCobroAlquiler) =>
    enviar("POST", `${URL}/${id}/cobros`, csrf, cobro, DetalleContratoSchema),
  );

export const useBorrarCobroAlquiler = () =>
  useCambio((csrf, cobroId: number) =>
    enviar("DELETE", `/api/panel/cobros-alquiler/${cobroId}`, csrf, undefined, DetalleContratoSchema),
  );
