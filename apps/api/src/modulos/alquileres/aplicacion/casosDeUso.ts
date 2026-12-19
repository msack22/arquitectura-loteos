import {
  DatosContratoSchema,
  GuardarContratoSchema,
  NuevoCobroAlquilerSchema,
  RescindirContratoSchema,
  ROLES_COMERCIALES,
  type Alquileres,
  type Contrato,
  type DatosContrato,
  type DetalleContrato,
  type UsuarioSesion,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import { detalleDelContrato, resumenDelContrato } from "../dominio/alquileres.ts";
import type {
  FuenteIndicesAlquiler,
  PropiedadesDelAlquiler,
  RepositorioCobrosAlquiler,
  RepositorioContratos,
} from "./puertos.ts";

export interface DependenciasAlquileres {
  contratos: RepositorioContratos;
  cobros: RepositorioCobrosAlquiler;
  indices: FuenteIndicesAlquiler;
  propiedades: PropiedadesDelAlquiler;
  reloj: Reloj;
}

/** Los contratos y sus cobros los ven y cargan administración y ventas (tienen datos personales de las partes). */
class BaseAlquileres {
  constructor(protected readonly d: DependenciasAlquileres) {}

  protected hoy() {
    return fechaEnArgentina(this.d.reloj.ahora());
  }

  protected async contrato(id: number) {
    const c = await this.d.contratos.obtener(id);
    if (!c) throw noEncontrado("Ese contrato no existe.");
    return c;
  }

  protected async exigirPropiedad(datos: DatosContrato) {
    if (datos.propiedad_id !== null && !(await this.d.propiedades.existe(datos.propiedad_id))) {
      throw new ErrorDeDominio("Esa propiedad no existe.", "propiedad_inexistente");
    }
  }

  protected async detalle(c: Contrato): Promise<DetalleContrato> {
    const [cobros, valores] = await Promise.all([this.d.cobros.delContrato(c.id), this.d.indices.valores()]);
    return detalleDelContrato(c, cobros, valores, this.hoy());
  }
}

export class VerAlquileres extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null): Promise<Alquileres> {
    exigirRol(actor, ROLES_COMERCIALES);
    const [contratos, cobros, valores] = await Promise.all([
      this.d.contratos.listar(),
      this.d.cobros.todos(),
      this.d.indices.valores(),
    ]);
    const hoy = this.hoy();
    const detalles = contratos.map((c) =>
      detalleDelContrato(
        c,
        cobros.filter((x) => x.contrato_id === c.id),
        valores,
        hoy,
      ),
    );
    return {
      contratos: detalles.map(resumenDelContrato),
      avisos: detalles.flatMap((d) => d.avisos).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    };
  }
}

export class VerContrato extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, id: number) {
    exigirRol(actor, ROLES_COMERCIALES);
    return this.detalle(await this.contrato(id));
  }
}

export class CrearContrato extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, entrada: unknown) {
    const usuario = exigirRol(actor, ROLES_COMERCIALES);
    const datos = validar(DatosContratoSchema, entrada);
    await this.exigirPropiedad(datos);
    const nuevo: Omit<Contrato, "id"> = {
      revision: 1,
      datos,
      rescision: null,
      creado_por: usuario.nombre,
      creado_el: this.d.reloj.ahora().toISOString(),
    };
    return this.detalle({ ...nuevo, id: await this.d.contratos.crear(nuevo) });
  }
}

export class GuardarContrato extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown) {
    exigirRol(actor, ROLES_COMERCIALES);
    const { revision, contrato: datos } = validar(GuardarContratoSchema, entrada);
    const actual = await this.contrato(id);
    if (actual.revision !== revision) throw conflicto();
    await this.exigirPropiedad(datos);
    if (
      actual.rescision &&
      (actual.rescision.fecha <= datos.inicio_el || actual.rescision.fecha > datos.fin_el)
    ) {
      throw new ErrorDeDominio("La rescisión tiene que quedar dentro del contrato.", "dato_invalido");
    }
    const nuevo: Contrato = { ...actual, revision: revision + 1, datos };
    if (!(await this.d.contratos.guardar(revision, nuevo))) throw conflicto();
    return this.detalle(nuevo);
  }
}

/** Terminar el contrato antes de tiempo: desde esa fecha ya no se esperan cobros ni ajustes. */
export class RescindirContrato extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown) {
    const usuario = exigirRol(actor, ROLES_COMERCIALES);
    const { revision, fecha, motivo } = validar(RescindirContratoSchema, entrada);
    const actual = await this.contrato(id);
    if (actual.revision !== revision) throw conflicto();
    if (actual.rescision) throw new ErrorDeDominio("El contrato ya está rescindido.", "ya_rescindido", 409);
    if (fecha <= actual.datos.inicio_el || fecha > actual.datos.fin_el) {
      throw new ErrorDeDominio("La fecha tiene que estar dentro del contrato.", "dato_invalido");
    }
    const cobros = await this.d.cobros.delContrato(id);
    if (cobros.some((c) => c.periodo > fecha.slice(0, 7))) {
      throw new ErrorDeDominio(
        "Hay cobros registrados después de esa fecha. Borralos antes de rescindir.",
        "cobros_posteriores",
        409,
      );
    }
    const nuevo: Contrato = {
      ...actual,
      revision: revision + 1,
      rescision: { fecha, motivo, por: usuario.nombre },
    };
    if (!(await this.d.contratos.guardar(revision, nuevo))) throw conflicto();
    return this.detalle(nuevo);
  }
}

/** Solo para un contrato cargado por error: con cobros se rescinde, no se borra. */
export class BorrarContrato extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, id: number) {
    exigirRol(actor, ROLES_COMERCIALES);
    const actual = await this.contrato(id);
    if ((await this.d.cobros.delContrato(id)).length > 0) {
      throw new ErrorDeDominio(
        "Tiene cobros registrados: rescindilo en lugar de borrarlo.",
        "tiene_cobros",
        409,
      );
    }
    if (!(await this.d.contratos.borrar(id, actual.revision))) throw conflicto();
  }
}

export class RegistrarCobroAlquiler extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, contratoId: number, entrada: unknown) {
    const usuario = exigirRol(actor, ROLES_COMERCIALES);
    const cobro = validar(NuevoCobroAlquilerSchema, entrada);
    const c = await this.contrato(contratoId);
    const detalle = await this.detalle(c);
    if (!detalle.meses.some((m) => m.periodo === cobro.periodo)) {
      throw new ErrorDeDominio("Ese mes no es parte del contrato.", "mes_fuera_del_contrato");
    }
    if (cobro.fecha > this.hoy()) throw new ErrorDeDominio("Esa fecha todavía no llegó.", "dato_invalido");
    const id = await this.d.cobros.crear({
      ...cobro,
      contrato_id: contratoId,
      registrado_por: usuario.nombre,
      registrado_el: this.d.reloj.ahora().toISOString(),
    });
    if (id === null) throw conflicto("Ese mes ya tiene un cobro registrado.");
    return this.detalle(c);
  }
}

export class BorrarCobroAlquiler extends BaseAlquileres {
  async ejecutar(actor: UsuarioSesion | null, id: number) {
    exigirRol(actor, ROLES_COMERCIALES);
    const cobro = await this.d.cobros.obtener(id);
    if (!cobro || !(await this.d.cobros.borrar(id))) throw noEncontrado("Ese cobro no existe.");
    return this.detalle(await this.contrato(cobro.contrato_id));
  }
}
