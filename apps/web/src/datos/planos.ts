import {
  PlanoSchema,
  PlanosSchema,
  type CambioEstadoPlano,
  type EditarPlano,
  type NuevaVersionPlano,
  type NuevoPlano,
  type Plano,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

const claves = {
  delProyecto: (proyectoId: number) => ["panel", "proyectos", proyectoId, "planos"] as const,
  linea: (proyectoId: number) => ["panel", "proyectos", proyectoId, "linea"] as const,
  plano: (id: number) => ["panel", "planos", id] as const,
};

export function usePlanosDelProyecto(proyectoId: number) {
  return useQuery({
    queryKey: claves.delProyecto(proyectoId),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/proyectos/${proyectoId}/planos`, PlanosSchema, signal),
  });
}

export function usePlano(id: number | null) {
  return useQuery({
    queryKey: claves.plano(id ?? 0),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/planos/${id}`, PlanoSchema, signal),
    enabled: id !== null,
    staleTime: 0,
  });
}

function useCambioPlano<E>(
  proyectoId: number,
  pedido: (csrf: string | undefined, entrada: E) => Promise<Plano>,
) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (p) => {
      cliente.setQueryData(claves.plano(p.id), p);
      void cliente.invalidateQueries({ queryKey: claves.delProyecto(proyectoId) });
      void cliente.invalidateQueries({ queryKey: claves.linea(proyectoId) });
    },
    onError: alVencer,
  });
}

export const useCrearPlano = (proyectoId: number) =>
  useCambioPlano(proyectoId, (csrf, datos: NuevoPlano) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/planos`, csrf, datos, PlanoSchema),
  );

export const useEditarPlano = (proyectoId: number, id: number) =>
  useCambioPlano(proyectoId, (csrf, datos: EditarPlano) =>
    enviar("PUT", `/api/panel/planos/${id}`, csrf, datos, PlanoSchema),
  );

export const useSubirVersionPlano = (proyectoId: number, id: number) =>
  useCambioPlano(proyectoId, (csrf, datos: NuevaVersionPlano) =>
    enviar("POST", `/api/panel/planos/${id}/versiones`, csrf, datos, PlanoSchema),
  );

export const useCambiarEstadoPlano = (proyectoId: number, id: number) =>
  useCambioPlano(proyectoId, (csrf, c: CambioEstadoPlano & { numero: number }) => {
    const { numero, ...cambio } = c;
    return enviar("POST", `/api/panel/planos/${id}/versiones/${numero}/estado`, csrf, cambio, PlanoSchema);
  });

/** El PDF se sube primero (privado) y después se usa como versión. */
export function useSubirPdfPlano() {
  const csrf = useSesion().data?.csrf;
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (archivo: File) => {
      const datos = new FormData();
      datos.append("archivo", archivo);
      return enviar(
        "POST",
        "/api/panel/archivos/planos",
        csrf,
        datos,
        z.object({ archivo: z.string(), url: z.string() }),
      );
    },
    onError: alVencer,
  });
}
