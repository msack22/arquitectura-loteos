import {
  AnularGastoSchema,
  CambioEstadoCertificadoSchema,
  GastoEntradaSchema,
  GuardarCertificadoSchema,
  ROLES_ARQUITECTURA,
  type Certificado,
  type Gasto,
  type Moneda,
  type TableroObra,
  type UsuarioSesion,
} from "@asociados/shared";
import { conflicto, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import {
  anteriorA,
  calcularCertificado,
  cambiarEstadoCertificado,
  editarCertificado,
  exigirBorrable,
  nuevoCertificado,
  type CertificadoGuardado,
} from "../dominio/certificado.ts";
import { anularGasto, montoEn, nuevoGasto, type GastoGuardado } from "../dominio/gasto.ts";
import {
  exigirAprobada,
  versionAprobada,
  versionNumero,
  type PresupuestoReferencia,
} from "../dominio/referencia.ts";
import { armarTablero } from "../dominio/tablero.ts";
import type {
  ConsultaPresupuestos,
  DirectorioProveedores,
  GeneradorPdfCertificado,
  LectorArchivos,
  LectorTiposDeCambio,
  RepositorioCertificados,
  RepositorioGastos,
} from "./puertos.ts";

export interface DependenciasObra {
  gastos: RepositorioGastos;
  certificados: RepositorioCertificados;
  presupuestos: ConsultaPresupuestos;
  contactos: DirectorioProveedores;
  tiposDeCambio: LectorTiposDeCambio;
  reloj: Reloj;
}

/** Lo común: cargar el presupuesto y armar lo que se devuelve. */
class BaseObra {
  constructor(protected readonly d: DependenciasObra) {}

  protected hoy() {
    return fechaEnArgentina(this.d.reloj.ahora());
  }

  protected async presupuesto(id: number): Promise<PresupuestoReferencia> {
    const p = await this.d.presupuestos.obtener(id);
    if (!p) throw noEncontrado("Ese presupuesto no existe.");
    return p;
  }

  protected async certificado(id: number): Promise<CertificadoGuardado> {
    const c = await this.d.certificados.obtener(id);
    if (!c) throw noEncontrado("Ese certificado no existe.");
    return c;
  }

  protected async gastos(gs: GastoGuardado[], moneda: Moneda | null): Promise<Gasto[]> {
    const nombres = new Map((await this.d.contactos.listar()).map((c) => [c.id, c.nombre]));
    return gs.map((g) => ({
      id: g.id,
      fecha: g.fecha,
      rubro_ref: g.rubro_ref,
      rubro: g.rubro_nombre,
      proveedor:
        g.proveedor_id === null ? null : { id: g.proveedor_id, nombre: nombres.get(g.proveedor_id) ?? "—" },
      descripcion: g.descripcion,
      moneda: g.moneda,
      monto: g.monto,
      tipo_cambio: g.tipo_cambio,
      monto_presupuesto: moneda ? montoEn(g, moneda) : g.monto,
      comprobante: g.comprobante,
      cargado_por: g.cargado_por,
      cargado_el: g.cargado_el,
      anulado: g.anulado,
    }));
  }

  protected detalle(
    p: PresupuestoReferencia,
    c: CertificadoGuardado,
    todos: CertificadoGuardado[],
  ): Certificado {
    const version = versionNumero(p, c.version_numero);
    const calculado = calcularCertificado(c, version, anteriorA(todos, c.numero));
    return {
      id: c.id,
      numero: c.numero,
      estado: c.estado,
      fecha: c.fecha,
      moneda: version.moneda,
      monto: calculado.monto,
      emitido_el: c.emitido_el,
      cobrado_el: c.cobrado_el,
      presupuesto: { id: p.id, titulo: p.titulo, proyecto: { id: p.proyecto.id, nombre: p.proyecto.nombre } },
      version_numero: c.version_numero,
      revision: c.revision,
      rubros: calculado.rubros,
      acumulado: calculado.acumulado,
      total_obra: version.total,
      nota: c.nota,
      fotos: c.fotos,
      creado_por: c.creado_por,
      estado_por: c.estado_por,
    };
  }
}

export class VerTablero extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, presupuestoId: number): Promise<TableroObra> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const p = await this.presupuesto(presupuestoId);
    const [gastos, certificados] = await Promise.all([
      this.d.gastos.listar(p.id),
      this.d.certificados.listar(p.id),
    ]);
    return armarTablero(p, await this.gastos(gastos, versionAprobada(p)?.moneda ?? null), certificados);
  }
}

export class RegistrarGasto extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, presupuestoId: number, entrada: unknown): Promise<Gasto> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(GastoEntradaSchema, entrada);
    const p = await this.presupuesto(presupuestoId);
    const version = exigirAprobada(p);
    const [proveedor, indices] = await Promise.all([
      datos.proveedor_id === null ? null : this.d.contactos.obtener(datos.proveedor_id),
      this.d.tiposDeCambio.listar(),
    ]);
    const nuevo = nuevoGasto(datos, {
      presupuestoId: p.id,
      version,
      proveedor,
      tipoCambio: indices.tipos_cambio.filter((t) => t.fecha <= datos.fecha).at(-1) ?? null,
      hoy: this.hoy(),
      por: usuario.nombre,
      ahora: this.d.reloj.ahora().toISOString(),
    });
    const id = await this.d.gastos.agregar(nuevo);
    return (await this.gastos([{ ...nuevo, id }], version.moneda))[0]!;
  }
}

export class AnularGasto extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, gastoId: number, entrada: unknown): Promise<Gasto> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { motivo } = validar(AnularGastoSchema, entrada);
    const g = await this.d.gastos.obtener(gastoId);
    if (!g) throw noEncontrado("Ese gasto no existe.");
    const anulado = anularGasto(g, motivo, usuario.nombre, this.d.reloj.ahora().toISOString());
    if (!(await this.d.gastos.anular(gastoId, anulado.anulado!)))
      throw conflicto("Ese gasto ya está anulado.");
    const p = await this.presupuesto(g.presupuesto_id);
    return (await this.gastos([anulado], versionAprobada(p)?.moneda ?? null))[0]!;
  }
}

/** Certificado nuevo en borrador, con el avance del anterior como punto de partida. */
export class CrearCertificado extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, presupuestoId: number): Promise<Certificado> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const p = await this.presupuesto(presupuestoId);
    const version = exigirAprobada(p);
    const todos = await this.d.certificados.listar(p.id);
    const nuevo = nuevoCertificado(todos, p, version, {
      hoy: this.hoy(),
      por: usuario.nombre,
      ahora: this.d.reloj.ahora().toISOString(),
    });
    const id = await this.d.certificados.crear(nuevo);
    if (id === null) throw conflicto("Otra persona creó un certificado recién. Recargá y probá de nuevo.");
    const creado = { ...nuevo, id };
    return this.detalle(p, creado, [...todos, creado]);
  }
}

export class VerCertificado extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<Certificado> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const c = await this.certificado(id);
    const p = await this.presupuesto(c.presupuesto_id);
    return this.detalle(p, c, await this.d.certificados.listar(p.id));
  }
}

export class GuardarCertificado extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Certificado> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...datos } = validar(GuardarCertificadoSchema, entrada);
    const c = await this.certificado(id);
    if (c.revision !== revision) throw conflicto();
    const p = await this.presupuesto(c.presupuesto_id);
    const todos = await this.d.certificados.listar(p.id);
    const editado = editarCertificado(c, datos, {
      version: versionNumero(p, c.version_numero),
      anterior: anteriorA(todos, c.numero),
      hoy: this.hoy(),
    });
    if (!(await this.d.certificados.guardar(revision, editado))) throw conflicto();
    return this.detalle(p, editado, todos);
  }
}

export class CambiarEstadoCertificado extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<Certificado> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { revision, ...cambio } = validar(CambioEstadoCertificadoSchema, entrada);
    const c = await this.certificado(id);
    if (c.revision !== revision) throw conflicto();
    const p = await this.presupuesto(c.presupuesto_id);
    const todos = await this.d.certificados.listar(p.id);
    const { monto } = calcularCertificado(c, versionNumero(p, c.version_numero), anteriorA(todos, c.numero));
    const nuevo = cambiarEstadoCertificado(c, cambio, {
      hoy: this.hoy(),
      por: usuario.nombre,
      esUltimo: todos.at(-1)?.id === c.id,
      monto,
    });
    if (!(await this.d.certificados.guardar(revision, nuevo))) throw conflicto();
    return this.detalle(p, nuevo, todos);
  }
}

export class BorrarCertificado extends BaseObra {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<void> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const c = await this.certificado(id);
    exigirBorrable(c);
    if (!(await this.d.certificados.borrar(id, c.revision))) throw conflicto();
  }
}

/** El PDF para el cliente, con las fotos de respaldo. El nombre del archivo no lleva datos del cliente. */
export class EmitirPdfCertificado extends BaseObra {
  constructor(
    d: DependenciasObra,
    private readonly archivos: LectorArchivos,
    private readonly pdf: GeneradorPdfCertificado,
  ) {
    super(d);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number) {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const c = await this.certificado(id);
    const p = await this.presupuesto(c.presupuesto_id);
    const certificado = this.detalle(p, c, await this.d.certificados.listar(p.id));
    const imagenes = c.fotos.filter((f) => f.endsWith(".jpg") || f.endsWith(".png"));
    const fotos = (await Promise.all(imagenes.map((f) => this.archivos.leer(f)))).filter(
      (b): b is Buffer => b !== null,
    );
    const bytes = await this.pdf.certificado({ proyecto: p.proyecto, certificado, fotos });
    return { nombre: `certificado-${p.id}-${c.numero}.pdf`, bytes };
  }
}
