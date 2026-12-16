import {
  ROLES_ARQUITECTURA,
  TipoCambioEntradaSchema,
  ValorIndiceEntradaSchema,
  type Indices,
  type SerieIndice,
  type UsuarioSesion,
} from "@asociados/shared";
import { ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import type { RepositorioIndices } from "./puertos.ts";

export class VerIndices {
  constructor(private readonly repo: RepositorioIndices) {}

  async ejecutar(actor: UsuarioSesion | null): Promise<Indices> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return this.repo.listar();
  }
}

/** Cargar o corregir el valor de un mes (se publica con un mes o dos de atraso: no puede ser de un mes futuro). */
export class GuardarValorIndice {
  constructor(
    private readonly repo: RepositorioIndices,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(actor: UsuarioSesion | null, serie: SerieIndice, periodo: string, entrada: unknown) {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { valor } = validar(ValorIndiceEntradaSchema, entrada);
    if (periodo > fechaEnArgentina(this.reloj.ahora()).slice(0, 7)) {
      throw new ErrorDeDominio("Ese mes todavía no llegó.", "dato_invalido");
    }
    await this.repo.guardarValor({ serie, periodo, valor }, usuario.nombre);
    return this.repo.listar();
  }
}

export class BorrarValorIndice {
  constructor(private readonly repo: RepositorioIndices) {}

  async ejecutar(actor: UsuarioSesion | null, serie: SerieIndice, periodo: string) {
    exigirRol(actor, ROLES_ARQUITECTURA);
    if (!(await this.repo.borrarValor(serie, periodo))) throw noEncontrado("Ese valor no está cargado.");
    return this.repo.listar();
  }
}

export class GuardarTipoCambio {
  constructor(
    private readonly repo: RepositorioIndices,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(actor: UsuarioSesion | null, fecha: string, entrada: unknown) {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { ars_por_usd } = validar(TipoCambioEntradaSchema, entrada);
    if (fecha > fechaEnArgentina(this.reloj.ahora())) {
      throw new ErrorDeDominio("Esa fecha todavía no llegó.", "dato_invalido");
    }
    await this.repo.guardarTipoCambio({ fecha, ars_por_usd }, usuario.nombre);
    return this.repo.listar();
  }
}

export class BorrarTipoCambio {
  constructor(private readonly repo: RepositorioIndices) {}

  async ejecutar(actor: UsuarioSesion | null, fecha: string) {
    exigirRol(actor, ROLES_ARQUITECTURA);
    if (!(await this.repo.borrarTipoCambio(fecha))) throw noEncontrado("Ese tipo de cambio no está cargado.");
    return this.repo.listar();
  }
}
