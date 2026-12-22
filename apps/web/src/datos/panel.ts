import {
  LoteoPanelSchema,
  LotePanelSchema,
  ListaConsultasSchema,
  PresentacionLoteoSchema,
  PropiedadSchema,
  RegistroHistorialSchema,
  ResultadoImportacionSchema,
  rutaApiLoteo,
  type CambioLote,
  type LoteoGeoJSON,
  type PresentacionLoteo,
  type Propiedad,
  type PropiedadEntrada,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { enviar, obtenerJson } from "./api";
import { CLAVE_PROPIEDADES } from "./propiedades";
import { useAlVencerSesion, useSesion } from "./sesion";

/** Todo lo del panel cuelga de la clave "panel": al salir se borra junto. */
const claves = {
  loteo: (id: number) => ["panel", "loteo", id] as const,
  historial: (id: number, lote: string) => ["panel", "historial", id, lote] as const,
  consultas: ["panel", "consultas"] as const,
};

const useCsrf = () => useSesion().data?.csrf;

export function useLoteoPanel(propiedadId: number) {
  return useQuery({
    queryKey: claves.loteo(propiedadId),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/loteos/${propiedadId}`, LoteoPanelSchema, signal),
    staleTime: 0,
  });
}

/** Invalida lo que ve el panel y lo que ve el sitio público del mismo loteo. */
function useRefrescarLoteo(propiedadId: number) {
  const cliente = useQueryClient();
  return () => {
    void cliente.invalidateQueries({ queryKey: claves.loteo(propiedadId) });
    void cliente.invalidateQueries({ queryKey: ["loteo", rutaApiLoteo(propiedadId)] });
    void cliente.invalidateQueries({ queryKey: ["panel", "historial", propiedadId] });
  };
}

export function useCambiarLote(propiedadId: number) {
  const csrf = useCsrf();
  const refrescar = useRefrescarLoteo(propiedadId);
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: ({ loteId, cambio }: { loteId: string; cambio: CambioLote }) =>
      enviar(
        "PATCH",
        `/api/panel/loteos/${propiedadId}/lotes/${encodeURIComponent(loteId)}`,
        csrf,
        cambio,
        LotePanelSchema,
      ),
    onSuccess: refrescar,
    onError: alVencer,
  });
}

export function useHistorialLote(propiedadId: number, loteId: string) {
  return useQuery({
    queryKey: claves.historial(propiedadId, loteId),
    queryFn: ({ signal }) =>
      obtenerJson(
        `/api/panel/loteos/${propiedadId}/lotes/${encodeURIComponent(loteId)}/historial`,
        z.array(RegistroHistorialSchema),
        signal,
      ),
    staleTime: 0,
  });
}

export function useImportarPlano(propiedadId: number) {
  const csrf = useCsrf();
  const refrescar = useRefrescarLoteo(propiedadId);
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (archivo: LoteoGeoJSON) =>
      enviar("PUT", `/api/panel/loteos/${propiedadId}/plano`, csrf, archivo, ResultadoImportacionSchema),
    onSuccess: refrescar,
    onError: alVencer,
  });
}

/** Cómo se presenta el mapa en el sitio (solo el 3D, video de entrada y 3D, o solo el video). */
export function useGuardarPresentacion(propiedadId: number) {
  const csrf = useCsrf();
  const refrescar = useRefrescarLoteo(propiedadId);
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (presentacion: PresentacionLoteo) =>
      enviar(
        "PUT",
        `/api/panel/loteos/${propiedadId}/presentacion`,
        csrf,
        presentacion,
        PresentacionLoteoSchema,
      ),
    onSuccess: refrescar,
    onError: alVencer,
  });
}

/** Sube el video de entrada; la API lo acepta por sus primeros bytes (MP4 o WebM) y devuelve su dirección. */
export function useSubirVideo() {
  const csrf = useCsrf();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (archivo: File) => {
      const datos = new FormData();
      datos.append("video", archivo);
      return enviar("POST", "/api/panel/videos", csrf, datos, z.object({ url: z.string() }));
    },
    onError: alVencer,
  });
}

export function useGuardarPropiedad(id: number | null) {
  const csrf = useCsrf();
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (datos: PropiedadEntrada) =>
      id === null
        ? enviar("POST", "/api/panel/propiedades", csrf, datos, PropiedadSchema)
        : enviar("PUT", `/api/panel/propiedades/${id}`, csrf, datos, PropiedadSchema),
    onSuccess: (guardada) => {
      // Se agrega a la lista en memoria ya mismo (la pantalla siguiente la necesita) y después se refresca.
      cliente.setQueryData<Propiedad[]>(CLAVE_PROPIEDADES, (lista) =>
        lista ? [...lista.filter((p) => p.id !== guardada.id), guardada] : lista,
      );
      void cliente.invalidateQueries({ queryKey: CLAVE_PROPIEDADES });
    },
    onError: alVencer,
  });
}

export function useSubirFoto() {
  const csrf = useCsrf();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (archivo: File) => {
      const datos = new FormData();
      datos.append("foto", archivo);
      return enviar("POST", "/api/panel/fotos", csrf, datos, z.object({ url: z.string() }));
    },
    onError: alVencer,
  });
}

export function useConsultasPanel() {
  return useQuery({
    queryKey: claves.consultas,
    queryFn: ({ signal }) => obtenerJson("/api/panel/consultas", ListaConsultasSchema, signal),
    staleTime: 0,
  });
}
