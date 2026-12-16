import { NuevaConsultaSchema, ROLES_COMERCIALES, type Consulta, type UsuarioSesion } from "@asociados/shared";
import { exigirRol } from "../../../compartido/permisos.ts";
import type { Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import type { RepositorioConsultas } from "./puertos.ts";

/** Se llama justo antes de abrir WhatsApp. No guarda quién consultó (ver packages/shared/src/consultas.ts). */
export class RegistrarConsulta {
  constructor(
    private readonly repo: RepositorioConsultas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(entrada: unknown): Promise<void> {
    const c = validar(NuevaConsultaSchema, entrada);
    await this.repo.guardar({
      fecha: this.reloj.ahora().toISOString(),
      origen: c.origen,
      propiedad_id: c.propiedad_id ?? null,
      lote_id: c.lote_id ?? null,
    });
  }
}

export class ListarConsultas {
  constructor(private readonly repo: RepositorioConsultas) {}

  ejecutar(actor: UsuarioSesion | null): Promise<Consulta[]> {
    exigirRol(actor, ROLES_COMERCIALES);
    return this.repo.ultimas(500);
  }
}
