import type { FastifyInstance } from "fastify";
import { ErrorDeDominio } from "./errores.ts";

const METODOS_QUE_CAMBIAN = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Primera barrera contra CSRF (la segunda es el token del panel): un pedido que cambia algo tiene que venir
 * de este mismo sitio. Los navegadores actuales mandan `Sec-Fetch-Site`, que una página no puede falsificar:
 * si está, manda. Si no (navegadores viejos), se compara `Origin` con el propio sitio y los permitidos.
 * Sin ninguna de las dos (curl, pruebas) no hay navegador al que engañar.
 */
export function registrarControlDeOrigen(app: FastifyInstance, origenesPermitidos: readonly string[]) {
  app.addHook("onRequest", async (request) => {
    if (!METODOS_QUE_CAMBIAN.has(request.method)) return;
    const sitio = request.headers["sec-fetch-site"];
    if (sitio) {
      if (sitio !== "same-origin" && sitio !== "none") throw origenNoPermitido();
      return;
    }
    const origen = request.headers.origin;
    if (
      origen &&
      !origenesPermitidos.includes(origen) &&
      origen !== `${request.protocol}://${request.host}`
    ) {
      throw origenNoPermitido();
    }
  });
}

const origenNoPermitido = () =>
  new ErrorDeDominio("Pedido de otro sitio rechazado.", "origen_no_permitido", 403);
