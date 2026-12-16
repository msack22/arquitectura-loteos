import type { Config } from "./config.ts";
import { ConsultarSalud } from "./modulos/salud/aplicacion/consultarSalud.ts";
import type { VerificadorBase } from "./modulos/salud/aplicacion/puertos.ts";
import { VerificadorPostgres, VerificadorSinBase } from "./modulos/salud/infraestructura/verificadores.ts";

/**
 * Raíz de composición: el único lugar que elige implementaciones concretas (docs/ARQUITECTURA.md).
 * Los casos de uso reciben puertos; acá se decide qué adaptador va detrás de cada uno.
 */
export interface Contenedor {
  consultarSalud: ConsultarSalud;
}

export interface Sustituciones {
  verificadorBase?: VerificadorBase;
}

export function crearContenedor(config: Config, sustituciones: Sustituciones = {}): Contenedor {
  const verificadorBase =
    sustituciones.verificadorBase ??
    (config.DATABASE_URL ? new VerificadorPostgres(config.DATABASE_URL) : new VerificadorSinBase());

  return { consultarSalud: new ConsultarSalud(verificadorBase) };
}
