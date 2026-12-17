import {
  CertificadoSchema,
  GastoSchema,
  TableroObraSchema,
  type CambioEstadoCertificado,
  type Certificado,
  type GastoEntrada,
  type GuardarCertificado,
} from "@asociados/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { enviar, obtenerJson } from "./api";
import { useAlVencerSesion, useSesion } from "./sesion";

/** Cuelgan de "panel": al salir se borran junto con el resto. */
const claves = {
  tablero: (presupuestoId: number) => ["panel", "presupuestos", presupuestoId, "obra"] as const,
  certificado: (id: number) => ["panel", "certificados", id] as const,
  linea: (proyectoId: number) => ["panel", "proyectos", proyectoId, "linea"] as const,
};

export function useTableroObra(presupuestoId: number) {
  return useQuery({
    queryKey: claves.tablero(presupuestoId),
    queryFn: ({ signal }) =>
      obtenerJson(`/api/panel/presupuestos/${presupuestoId}/obra`, TableroObraSchema, signal),
    staleTime: 0,
  });
}

export function useCertificado(id: number | null) {
  return useQuery({
    queryKey: claves.certificado(id ?? 0),
    queryFn: ({ signal }) => obtenerJson(`/api/panel/certificados/${id}`, CertificadoSchema, signal),
    enabled: id !== null,
    staleTime: 0,
  });
}

export const urlPdfCertificado = (id: number) => `/api/panel/certificados/${id}/pdf`;

/** Después de cualquier cambio se refrescan el tablero y la línea de tiempo del proyecto. */
function useCambioObra<E, R>(
  presupuestoId: number,
  proyectoId: number,
  pedido: (csrf: string | undefined, entrada: E) => Promise<R>,
) {
  const csrf = useSesion().data?.csrf;
  const cliente = useQueryClient();
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (entrada: E) => pedido(csrf, entrada),
    onSuccess: (r) => {
      if (r && typeof r === "object" && "numero" in r && "rubros" in r) {
        const c = r as unknown as Certificado;
        cliente.setQueryData(claves.certificado(c.id), c);
      }
      void cliente.invalidateQueries({ queryKey: claves.tablero(presupuestoId) });
      void cliente.invalidateQueries({ queryKey: claves.linea(proyectoId) });
    },
    onError: alVencer,
  });
}

export const useRegistrarGasto = (presupuestoId: number, proyectoId: number) =>
  useCambioObra(presupuestoId, proyectoId, (csrf, datos: GastoEntrada) =>
    enviar("POST", `/api/panel/presupuestos/${presupuestoId}/gastos`, csrf, datos, GastoSchema),
  );

export const useAnularGasto = (presupuestoId: number, proyectoId: number) =>
  useCambioObra(presupuestoId, proyectoId, (csrf, a: { id: number; motivo: string }) =>
    enviar("POST", `/api/panel/gastos/${a.id}/anular`, csrf, { motivo: a.motivo }, GastoSchema),
  );

export const useCrearCertificado = (presupuestoId: number, proyectoId: number) =>
  useCambioObra<void, Certificado>(presupuestoId, proyectoId, (csrf) =>
    enviar(
      "POST",
      `/api/panel/presupuestos/${presupuestoId}/certificados`,
      csrf,
      undefined,
      CertificadoSchema,
    ),
  );

export const useGuardarCertificado = (presupuestoId: number, proyectoId: number, id: number) =>
  useCambioObra(presupuestoId, proyectoId, (csrf, datos: GuardarCertificado) =>
    enviar("PUT", `/api/panel/certificados/${id}`, csrf, datos, CertificadoSchema),
  );

export const useCambiarEstadoCertificado = (presupuestoId: number, proyectoId: number, id: number) =>
  useCambioObra(presupuestoId, proyectoId, (csrf, cambio: CambioEstadoCertificado) =>
    enviar("POST", `/api/panel/certificados/${id}/estado`, csrf, cambio, CertificadoSchema),
  );

export const useBorrarCertificado = (presupuestoId: number, proyectoId: number) =>
  useCambioObra(presupuestoId, proyectoId, (csrf, id: number) =>
    enviar("DELETE", `/api/panel/certificados/${id}`, csrf, undefined),
  );

/** Comprobantes y fotos de obra: privados (se ven con la sesión del panel). */
export function useSubirArchivoObra() {
  const csrf = useSesion().data?.csrf;
  const alVencer = useAlVencerSesion();
  return useMutation({
    mutationFn: (archivo: File) => {
      const datos = new FormData();
      datos.append("archivo", archivo);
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
