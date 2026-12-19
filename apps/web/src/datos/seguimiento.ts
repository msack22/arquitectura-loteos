import {
  AsientoSchema,
  AsientosSchema,
  PendienteSchema,
  PendientesSchema,
  VisitaSchema,
  VisitasSchema,
  type DatosPendiente,
  type DatosVisita,
  type NuevoAsiento,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

const claves = {
  visitas: (proyectoId: number) => ["panel", "proyectos", proyectoId, "visitas"] as const,
  libro: (proyectoId: number) => ["panel", "proyectos", proyectoId, "libro"] as const,
  pendientes: (proyectoId: number) => ["panel", "proyectos", proyectoId, "pendientes"] as const,
  linea: (proyectoId: number) => ["panel", "proyectos", proyectoId, "linea"] as const,
  visita: (id: number) => ["panel", "visitas", id] as const,
};

export const useVisitas = (proyectoId: number) =>
  useQuery({
    queryKey: claves.visitas(proyectoId),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/proyectos/${proyectoId}/visitas`, VisitasSchema, signal),
  });

export const useVisita = (id: number | null) =>
  useQuery({
    queryKey: claves.visita(id ?? 0),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/visitas/${id}`, VisitaSchema, signal),
    enabled: id !== null,
    staleTime: 0,
  });

export const useLibroDeObra = (proyectoId: number) =>
  useQuery({
    queryKey: claves.libro(proyectoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/proyectos/${proyectoId}/libro-de-obra`, AsientosSchema, signal),
  });

export const usePendientes = (proyectoId: number) =>
  useQuery({
    queryKey: claves.pendientes(proyectoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/proyectos/${proyectoId}/pendientes`, PendientesSchema, signal),
  });

/** Un cambio de seguimiento: al terminar, recarga la lista que tocó y la línea de tiempo del proyecto. */
function useCambio<E, R>(
  proyectoId: number,
  lista: (proyectoId: number) => readonly unknown[],
  pedido: (csrf: string | undefined, entrada: E) => Promise<R>,
) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: lista(proyectoId) });
      void cliente.invalidateQueries({ queryKey: claves.linea(proyectoId) });
    },
    onError: alVencer,
  });
}

export const useRegistrarVisita = (proyectoId: number) =>
  useCambio(proyectoId, claves.visitas, (csrf, v: DatosVisita) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/visitas`, csrf, v, VisitaSchema),
  );

export const useGuardarVisita = (proyectoId: number, id: number) =>
  useCambio(proyectoId, claves.visitas, (csrf, e: { revision: number; visita: DatosVisita }) =>
    enviar("PUT", `/api/panel/visitas/${id}`, csrf, e, VisitaSchema),
  );

export const useBorrarVisita = (proyectoId: number) =>
  useCambio(proyectoId, claves.visitas, (csrf, id: number) =>
    enviar("DELETE", `/api/panel/visitas/${id}`, csrf, undefined),
  );

export const useEmitirAsiento = (proyectoId: number) =>
  useCambio(proyectoId, claves.libro, (csrf, a: NuevoAsiento) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/libro-de-obra`, csrf, a, AsientoSchema),
  );

export const useAnularAsiento = (proyectoId: number) =>
  useCambio(proyectoId, claves.libro, (csrf, e: { id: number; motivo: string }) =>
    enviar("POST", `/api/panel/asientos/${e.id}/anular`, csrf, { motivo: e.motivo }, AsientoSchema),
  );

export const useCrearPendiente = (proyectoId: number) =>
  useCambio(proyectoId, claves.pendientes, (csrf, p: DatosPendiente) =>
    enviar("POST", `/api/panel/proyectos/${proyectoId}/pendientes`, csrf, p, PendienteSchema),
  );

export const useMarcarPendiente = (proyectoId: number) =>
  useCambio(proyectoId, claves.pendientes, (csrf, e: { id: number; revision: number; hecho: boolean }) =>
    enviar(
      "POST",
      `/api/panel/pendientes/${e.id}/hecho`,
      csrf,
      { revision: e.revision, hecho: e.hecho },
      PendienteSchema,
    ),
  );

export const useBorrarPendiente = (proyectoId: number) =>
  useCambio(proyectoId, claves.pendientes, (csrf, id: number) =>
    enviar("DELETE", `/api/panel/pendientes/${id}`, csrf, undefined),
  );

const LADO_MAXIMO = 2000;

/**
 * Antes de subir una foto del celular: la achica a 2000 px de lado como máximo y la vuelve a guardar como JPG.
 * Así sube rápido con datos móviles y, de paso, pierde los metadatos (EXIF), que suelen traer la ubicación GPS.
 * Si el navegador no puede (o la foto ya es chica), se sube tal cual.
 */
export async function prepararFoto(archivo: File): Promise<Blob> {
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return archivo;
  try {
    const imagen = await createImageBitmap(archivo, { imageOrientation: "from-image" });
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    const ctx = lienzo.getContext("2d");
    if (!ctx) return archivo;
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    const jpg = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.85));
    return jpg ?? archivo;
  } catch {
    return archivo;
  }
}

/** Sube una foto de visita (privada, como los comprobantes) y devuelve su nombre. */
export function useSubirFotoVisita() {
  const csrf = useSesion().data?.csrf;
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: async (archivo: File) => {
      const datos = new FormData();
      datos.append("archivo", await prepararFoto(archivo), "foto.jpg");
      return enviar(
        "POST",
        "/api/panel/archivos/obra",
        csrf,
        datos,
        z.object({ archivo: z.string(), url: z.string() }),
      );
    },
    onError: alVencer,
  });
}
