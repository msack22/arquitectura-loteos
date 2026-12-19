import { z } from "zod";
import { FechaSchema } from "./lotes.ts";
import { MonedaSchema } from "./propiedades.ts";
import {
  EstadoEtapaSchema,
  EstadoProyectoSchema,
  EtapaClaveSchema,
  TipoObraSchema,
  TotalesSchema,
} from "./proyectos.ts";
import { FotoVisitaSchema } from "./seguimiento.ts";

const Instante = z.iso.datetime({ offset: true });

// ---------------------------------------------------------------------------
// Portal del cliente (Sprint 8): un enlace privado, de solo lectura, con el avance, las fotos y los pagos de su
// obra. El enlace lleva un token al azar que la API guarda solo como hash: se ve una vez, al generarlo.

/** 32 bytes al azar en base64url. */
export const TOKEN_PORTAL = /^[A-Za-z0-9_-]{43}$/;

/** Lo que el panel sabe del enlace de un proyecto (nunca el token). */
export const AccesoPortalSchema = z.object({
  activo: z.boolean(),
  creado_el: Instante.nullable(),
  creado_por: z.string().nullable(),
});
export type AccesoPortal = z.infer<typeof AccesoPortalSchema>;

/** Respuesta al generar el enlace: la única vez que viaja el token. */
export const AccesoPortalCreadoSchema = AccesoPortalSchema.extend({ token: z.string().regex(TOKEN_PORTAL) });
export type AccesoPortalCreado = z.infer<typeof AccesoPortalCreadoSchema>;

/** La ruta del portal en el sitio, para armar el enlace que se le pasa al cliente. */
export const rutaPortal = (token: string) => `/portal/${token}`;
/** Las fotos del portal se sirven con el mismo token (no hace falta sesión). */
export const urlFotoPortal = (token: string, archivo: string) => `/api/portal/${token}/fotos/${archivo}`;

export const PortalClienteSchema = z.object({
  proyecto: z.object({
    nombre: z.string(),
    cliente: z.string(),
    ubicacion: z.string(),
    tipo_obra: TipoObraSchema,
    estado: EstadoProyectoSchema,
    etapa_actual: EtapaClaveSchema.nullable(),
  }),
  etapas: z.array(
    z.object({
      clave: EtapaClaveSchema,
      estado: EstadoEtapaSchema,
      inicio_el: FechaSchema.nullable(),
      fin_previsto_el: FechaSchema.nullable(),
      fin_el: FechaSchema.nullable(),
    }),
  ),
  /** Avance de obra: el porcentaje del último certificado emitido de cada presupuesto aprobado. */
  certificados: z.array(
    z.object({
      presupuesto: z.string(),
      numero: z.number().int().positive(),
      fecha: FechaSchema,
      estado: z.enum(["emitido", "cobrado"]),
      moneda: MonedaSchema,
      monto: z.number(),
      /** Lo certificado hasta este certificado sobre el total de la obra, de 0 a 100. */
      avance_pct: z.number(),
    }),
  ),
  /** Honorarios cobrados (sin los anulados). */
  pagos: z.array(
    z.object({ fecha: FechaSchema, etapa: EtapaClaveSchema, monto: z.number(), moneda: MonedaSchema }),
  ),
  totales: z.object({ honorarios: TotalesSchema, cobrado: TotalesSchema, saldo: TotalesSchema }),
  /** Solo las visitas marcadas para el cliente, de la más nueva a la más vieja. */
  visitas: z.array(
    z.object({
      id: z.number().int().positive(),
      fecha: FechaSchema,
      observaciones: z.string(),
      fotos: z.array(FotoVisitaSchema),
    }),
  ),
  actualizado_el: Instante,
});
export type PortalCliente = z.infer<typeof PortalClienteSchema>;
