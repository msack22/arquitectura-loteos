import type { Salud } from "@asociados/shared";
import type { VerificadorBase } from "./puertos.ts";

export class ConsultarSalud {
  constructor(private readonly base: VerificadorBase) {}

  async ejecutar(): Promise<Salud> {
    const base = await this.base.verificar();
    return { estado: base === "error" ? "degradado" : "ok", base };
  }
}
