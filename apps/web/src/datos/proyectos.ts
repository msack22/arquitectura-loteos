import {
  ContactoSchema,
  LineaDeTiempoSchema,
  ListaContactosSchema,
  ListaProyectosSchema,
  ProyectoDetalleSchema,
  type CambioEtapa,
  type CobroEntrada,
  type Contacto,
  type ContactoEntrada,
  type EdicionProyecto,
  type EtapaClave,
  type HitoEntrada,
  type ProyectoDetalle,
  type ProyectoEntrada,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

/** Cuelga de "panel": al salir se borra junto con el resto (son datos de clientes). */
const claves = {
  contactos: ["panel", "contactos"] as const,
  proyectos: ["panel", "proyectos"] as const,
  proyecto: (id: number) => ["panel", "proyectos", id] as const,
  linea: (id: number) => ["panel", "proyectos", id, "linea"] as const,
};
const URL_PROYECTOS = "/api/panel/proyectos";

export function useContactos() {
  return useQuery({
    queryKey: claves.contactos,
    queryFn: ({ signal }) => obtenerJson("/api/panel/contactos", ListaContactosSchema, signal),
    staleTime: 0,
  });
}

export function useGuardarContacto(id: number | null) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (datos: ContactoEntrada) =>
      id === null
        ? enviar("POST", "/api/panel/contactos", csrf, datos, ContactoSchema)
        : enviar("PUT", `/api/panel/contactos/${id}`, csrf, datos, ContactoSchema),
    onSuccess: (guardado) => {
      cliente.setQueryData<Contacto[]>(claves.contactos, (lista) =>
        lista ? [...lista.filter((c) => c.id !== guardado.id), guardado] : lista,
      );
      void cliente.invalidateQueries({ queryKey: claves.contactos });
      // El nombre del cliente aparece en los proyectos.
      void cliente.invalidateQueries({ queryKey: claves.proyectos });
    },
    onError: alVencer,
  });
}

export function useProyectos() {
  return useQuery({
    queryKey: claves.proyectos,
    queryFn: ({ signal }) => obtenerJson(URL_PROYECTOS, ListaProyectosSchema, signal),
    staleTime: 0,
  });
}

export function useProyecto(id: number | null) {
  return useQuery({
    queryKey: claves.proyecto(id ?? 0),
    queryFn: ({ signal }) => obtenerJson(`${URL_PROYECTOS}/${id}`, ProyectoDetalleSchema, signal),
    enabled: id !== null,
    staleTime: 0,
  });
}

export function useLineaDeTiempo(id: number) {
  return useQuery({
    queryKey: claves.linea(id),
    queryFn: ({ signal }) =>
      obtenerJson(`${URL_PROYECTOS}/${id}/linea-de-tiempo`, LineaDeTiempoSchema, signal),
    staleTime: 0,
  });
}

/**
 * Todos los cambios de un proyecto devuelven el proyecto actualizado (con su versión nueva): se guarda tal cual
 * y se refrescan el listado y la línea de tiempo.
 */
function useCambioProyecto<E>(pedido: (csrf: string | undefined, entrada: E) => Promise<ProyectoDetalle>) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (p) => {
      cliente.setQueryData(claves.proyecto(p.id), p);
      void cliente.invalidateQueries({ queryKey: claves.proyectos, exact: true });
      void cliente.invalidateQueries({ queryKey: claves.linea(p.id) });
    },
    onError: alVencer,
  });
}

export const useCrearProyecto = () =>
  useCambioProyecto((csrf, datos: ProyectoEntrada) =>
    enviar("POST", URL_PROYECTOS, csrf, datos, ProyectoDetalleSchema),
  );

export const useEditarProyecto = (id: number) =>
  useCambioProyecto((csrf, datos: EdicionProyecto) =>
    enviar("PUT", `${URL_PROYECTOS}/${id}`, csrf, datos, ProyectoDetalleSchema),
  );

export const useCambiarEtapa = (id: number) =>
  useCambioProyecto((csrf, { clave, cambio }: { clave: EtapaClave; cambio: CambioEtapa }) =>
    enviar("PATCH", `${URL_PROYECTOS}/${id}/etapas/${clave}`, csrf, cambio, ProyectoDetalleSchema),
  );

export const useRegistrarCobro = (id: number) =>
  useCambioProyecto((csrf, cobro: CobroEntrada) =>
    enviar("POST", `${URL_PROYECTOS}/${id}/cobros`, csrf, cobro, ProyectoDetalleSchema),
  );

export const useAnularCobro = (id: number) =>
  useCambioProyecto((csrf, cobroId: number) =>
    enviar("DELETE", `${URL_PROYECTOS}/${id}/cobros/${cobroId}`, csrf, undefined, ProyectoDetalleSchema),
  );

export const useAgregarHito = (id: number) =>
  useCambioProyecto((csrf, hito: HitoEntrada) =>
    enviar("POST", `${URL_PROYECTOS}/${id}/hitos`, csrf, hito, ProyectoDetalleSchema),
  );

export const useBorrarHito = (id: number) =>
  useCambioProyecto((csrf, hitoId: number) =>
    enviar("DELETE", `${URL_PROYECTOS}/${id}/hitos/${hitoId}`, csrf, undefined, ProyectoDetalleSchema),
  );
