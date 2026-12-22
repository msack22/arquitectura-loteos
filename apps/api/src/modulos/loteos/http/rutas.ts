import { CambioLoteSchema, LoteoGeoJSONSchema, PresentacionLoteoSchema } from "@asociados/shared";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  CambiarLote,
  GuardarPresentacionLoteo,
  ImportarPlano,
  ObtenerLoteoPanel,
  ObtenerLoteoPublico,
  VerHistorialLote,
} from "../aplicacion/casosDeUso.ts";

const Parametros = z.object({
  id: z.coerce.number().int().positive().max(2_147_483_647),
  lote: z.string().min(1).max(40).optional(),
});

export function rutasLoteos(casos: {
  publico: ObtenerLoteoPublico;
  panel: ObtenerLoteoPanel;
  cambiar: CambiarLote;
  historial: VerHistorialLote;
  importar: ImportarPlano;
  presentacion: GuardarPresentacionLoteo;
}) {
  return async (app: FastifyInstance) => {
    app.get("/api/loteos/:id", async (request) =>
      casos.publico.ejecutar(validar(Parametros, request.params).id),
    );

    app.get("/api/panel/loteos/:id", { preHandler: requiereSesion }, async (request) => {
      const { id } = validar(Parametros, request.params);
      return casos.panel.ejecutar(request.sesion?.usuario ?? null, id);
    });

    app.patch("/api/panel/loteos/:id/lotes/:lote", { preHandler: requiereSesion }, async (request) => {
      const { id, lote } = validar(Parametros, request.params);
      return casos.cambiar.ejecutar(
        request.sesion?.usuario ?? null,
        id,
        lote!,
        validar(CambioLoteSchema, request.body),
      );
    });

    app.get(
      "/api/panel/loteos/:id/lotes/:lote/historial",
      { preHandler: requiereSesion },
      async (request) => {
        const { id, lote } = validar(Parametros, request.params);
        return casos.historial.ejecutar(request.sesion?.usuario ?? null, id, lote!);
      },
    );

    app.put("/api/panel/loteos/:id/presentacion", { preHandler: requiereSesion }, async (request) => {
      const { id } = validar(Parametros, request.params);
      return casos.presentacion.ejecutar(
        request.sesion?.usuario ?? null,
        id,
        validar(PresentacionLoteoSchema, request.body),
      );
    });

    // Un plano de QGIS con cientos de lotes pesa más que el límite general de 1 MB.
    app.put(
      "/api/panel/loteos/:id/plano",
      { preHandler: requiereSesion, bodyLimit: 8 * 1024 * 1024 },
      async (request) => {
        const { id } = validar(Parametros, request.params);
        return casos.importar.ejecutar(
          request.sesion?.usuario ?? null,
          id,
          validar(LoteoGeoJSONSchema, request.body),
        );
      },
    );
  };
}
