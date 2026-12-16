import { FechaSchema, PeriodoSchema, SerieIndiceSchema } from "@asociados/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { validar } from "../../../compartido/validacion.ts";
import { requiereSesion } from "../../auth/http/autenticacion.ts";
import type {
  BorrarTipoCambio,
  BorrarValorIndice,
  GuardarTipoCambio,
  GuardarValorIndice,
  VerIndices,
} from "../aplicacion/casosDeUso.ts";

const ParamsValor = z.object({ serie: SerieIndiceSchema, periodo: PeriodoSchema });
const ParamsFecha = z.object({ fecha: FechaSchema });
const actor = (r: FastifyRequest) => r.sesion?.usuario ?? null;

export function rutasIndices(casos: {
  ver: VerIndices;
  guardarValor: GuardarValorIndice;
  borrarValor: BorrarValorIndice;
  guardarTipoCambio: GuardarTipoCambio;
  borrarTipoCambio: BorrarTipoCambio;
}) {
  return async (app: FastifyInstance) => {
    const conSesion = { preHandler: requiereSesion };
    app.get("/api/panel/indices", conSesion, async (r) => casos.ver.ejecutar(actor(r)));
    app.put("/api/panel/indices/:serie/:periodo", conSesion, async (r) => {
      const { serie, periodo } = validar(ParamsValor, r.params);
      return casos.guardarValor.ejecutar(actor(r), serie, periodo, r.body);
    });
    app.delete("/api/panel/indices/:serie/:periodo", conSesion, async (r) => {
      const { serie, periodo } = validar(ParamsValor, r.params);
      return casos.borrarValor.ejecutar(actor(r), serie, periodo);
    });
    app.put("/api/panel/tipos-de-cambio/:fecha", conSesion, async (r) =>
      casos.guardarTipoCambio.ejecutar(actor(r), validar(ParamsFecha, r.params).fecha, r.body),
    );
    app.delete("/api/panel/tipos-de-cambio/:fecha", conSesion, async (r) =>
      casos.borrarTipoCambio.ejecutar(actor(r), validar(ParamsFecha, r.params).fecha),
    );
  };
}
