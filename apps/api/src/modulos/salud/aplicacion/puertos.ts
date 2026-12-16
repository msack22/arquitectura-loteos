import type { EstadoComponente } from "@asociados/shared";

/** Puerto: cómo se entera el caso de uso de si la base responde. */
export interface VerificadorBase {
  verificar(): Promise<EstadoComponente>;
}
