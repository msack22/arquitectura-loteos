import {
  CambioEtapaSchema,
  CobroEntradaSchema,
  EdicionProyectoSchema,
  HitoEntradaSchema,
  ProyectoEntradaSchema,
  ROLES_ARQUITECTURA,
  type EtapaClave,
  type EventoLineaDeTiempo,
  type ProyectoDetalle,
  type ProyectoEntrada,
  type ProyectoResumen,
  type UsuarioSesion,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio, noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import { validar } from "../../../compartido/validacion.ts";
import { ordenarEventos } from "../dominio/lineaDeTiempo.ts";
import {
  aplicarCambioEtapa,
  etapaActual,
  etapasIniciales,
  resumirHonorarios,
  validarCobro,
  validarHonorariosConCobros,
  type Agregado,
  type ProyectoGuardado,
} from "../dominio/proyecto.ts";
import type {
  ConsultaLotes,
  DirectorioContactos,
  EditorProyectos,
  FuenteLineaDeTiempo,
  LectorProyectos,
  RepositorioHitos,
} from "./puertos.ts";

const proyectoInexistente = () => noEncontrado("Ese proyecto no existe.");
const hoyDe = (reloj: Reloj) => fechaEnArgentina(reloj.ahora());

function resumen(p: ProyectoGuardado, etapas: Agregado["etapas"], cliente: string): ProyectoResumen {
  return {
    id: p.id,
    version: p.version,
    nombre: p.nombre,
    cliente: { id: p.cliente_id, nombre: cliente },
    ubicacion: p.ubicacion,
    tipo_obra: p.tipo_obra,
    estado: p.estado,
    etapa_actual: etapaActual(etapas),
    creado_el: p.creado_el,
  };
}

/** Arma lo que ve el panel de un proyecto. Lo usan la lectura y todos los cambios (devuelven el proyecto nuevo). */
class LecturaProyecto {
  constructor(
    protected readonly repo: LectorProyectos,
    protected readonly hitos: RepositorioHitos,
    protected readonly contactos: DirectorioContactos,
    protected readonly reloj: Reloj,
  ) {}

  protected async cargar(id: number): Promise<Agregado> {
    const agregado = await this.repo.obtener(id);
    if (!agregado) throw proyectoInexistente();
    return agregado;
  }

  protected async detalle(id: number): Promise<ProyectoDetalle> {
    const a = await this.cargar(id);
    const [cliente, hitos] = await Promise.all([
      this.contactos.obtener(a.proyecto.cliente_id),
      this.hitos.listar(id),
    ]);
    const { etapas, totales } = resumirHonorarios(a, hoyDe(this.reloj));
    const p = a.proyecto;
    return {
      ...resumen(p, a.etapas, cliente?.nombre ?? "—"),
      superficie_m2: p.superficie_m2,
      honorario_total: p.honorario_total,
      notas: p.notas,
      etapas,
      cobros: [...a.cobros].sort((x, y) => y.fecha.localeCompare(x.fecha) || y.id - x.id),
      hitos,
      totales,
    };
  }
}

export class ListarProyectos {
  constructor(
    private readonly repo: LectorProyectos,
    private readonly contactos: DirectorioContactos,
  ) {}

  async ejecutar(actor: UsuarioSesion | null): Promise<ProyectoResumen[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const [proyectos, contactos] = await Promise.all([this.repo.listar(), this.contactos.listar()]);
    const nombres = new Map(contactos.map((c) => [c.id, c.nombre]));
    return proyectos
      .map(({ proyecto, etapas }) => resumen(proyecto, etapas, nombres.get(proyecto.cliente_id) ?? "—"))
      .sort((a, b) => b.id - a.id);
  }
}

export class ObtenerProyecto extends LecturaProyecto {
  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<ProyectoDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    return this.detalle(id);
  }
}

/** Reglas comunes al crear y al editar: el cliente existe y es cliente; el lote, si hay, existe. */
async function validarReferencias(
  datos: ProyectoEntrada,
  contactos: DirectorioContactos,
  lotes: ConsultaLotes,
) {
  const cliente = await contactos.obtener(datos.cliente_id);
  if (!cliente || cliente.tipo !== "cliente") {
    throw new ErrorDeDominio("Elegí un cliente de la lista de contactos.", "dato_invalido");
  }
  const u = datos.ubicacion;
  if (u.tipo === "lote" && !(await lotes.existeLote(u.propiedad_id, u.lote_id))) {
    throw new ErrorDeDominio("Ese lote no existe en el loteo elegido.", "dato_invalido");
  }
}

export class CrearProyecto extends LecturaProyecto {
  constructor(
    private readonly editor: EditorProyectos,
    hitos: RepositorioHitos,
    contactos: DirectorioContactos,
    private readonly lotes: ConsultaLotes,
    reloj: Reloj,
  ) {
    super(editor, hitos, contactos, reloj);
  }

  async ejecutar(actor: UsuarioSesion | null, entrada: unknown): Promise<ProyectoDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const datos = validar(ProyectoEntradaSchema, entrada);
    await validarReferencias(datos, this.contactos, this.lotes);
    const id = await this.editor.crear(datos, etapasIniciales(), this.reloj.ahora().toISOString());
    return this.detalle(id);
  }
}

export class EditarProyecto extends LecturaProyecto {
  constructor(
    private readonly editor: EditorProyectos,
    hitos: RepositorioHitos,
    contactos: DirectorioContactos,
    private readonly lotes: ConsultaLotes,
    reloj: Reloj,
  ) {
    super(editor, hitos, contactos, reloj);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<ProyectoDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { version, ...datos } = validar(EdicionProyectoSchema, entrada);
    const a = await this.cargar(id);
    if (a.proyecto.version !== version) throw conflicto();
    await validarReferencias(datos, this.contactos, this.lotes);
    validarHonorariosConCobros(a.etapas, a.cobros, datos);
    if (!(await this.editor.actualizar(id, version, datos))) throw conflicto();
    return this.detalle(id);
  }
}

export class CambiarEtapa extends LecturaProyecto {
  constructor(
    private readonly editor: EditorProyectos,
    hitos: RepositorioHitos,
    contactos: DirectorioContactos,
    reloj: Reloj,
  ) {
    super(editor, hitos, contactos, reloj);
  }

  async ejecutar(
    actor: UsuarioSesion | null,
    id: number,
    clave: EtapaClave,
    entrada: unknown,
  ): Promise<ProyectoDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const { version, ...cambio } = validar(CambioEtapaSchema, entrada);
    const a = await this.cargar(id);
    if (a.proyecto.version !== version) throw conflicto();
    const etapa = a.etapas.find((e) => e.clave === clave)!;
    const nueva = aplicarCambioEtapa(etapa, cambio, hoyDe(this.reloj));
    validarHonorariosConCobros([nueva], a.cobros, a.proyecto);
    if (!(await this.editor.guardarEtapa(id, version, nueva))) throw conflicto();
    return this.detalle(id);
  }
}

export class RegistrarCobro extends LecturaProyecto {
  constructor(
    private readonly editor: EditorProyectos,
    hitos: RepositorioHitos,
    contactos: DirectorioContactos,
    reloj: Reloj,
  ) {
    super(editor, hitos, contactos, reloj);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<ProyectoDetalle> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const { version, ...cobro } = validar(CobroEntradaSchema, entrada);
    const a = await this.cargar(id);
    if (a.proyecto.version !== version) throw conflicto();
    validarCobro(a, cobro, hoyDe(this.reloj));
    // La versión evita que dos cobros a la vez superen juntos el saldo.
    if (!(await this.editor.agregarCobro(id, version, { ...cobro, registrado_por: usuario.nombre }))) {
      throw conflicto();
    }
    return this.detalle(id);
  }
}

/** Anular un cobro mal cargado: solo administración. */
export class AnularCobro extends LecturaProyecto {
  constructor(
    private readonly editor: EditorProyectos,
    hitos: RepositorioHitos,
    contactos: DirectorioContactos,
    reloj: Reloj,
  ) {
    super(editor, hitos, contactos, reloj);
  }

  async ejecutar(actor: UsuarioSesion | null, id: number, cobroId: number): Promise<ProyectoDetalle> {
    const usuario = exigirRol(actor, ["admin"]);
    await this.cargar(id);
    const anulado = await this.editor.anularCobro(
      id,
      cobroId,
      usuario.nombre,
      this.reloj.ahora().toISOString(),
    );
    if (!anulado) throw noEncontrado("Ese cobro no existe.");
    return this.detalle(id);
  }
}

export class AgregarHito extends LecturaProyecto {
  async ejecutar(actor: UsuarioSesion | null, id: number, entrada: unknown): Promise<ProyectoDetalle> {
    const usuario = exigirRol(actor, ROLES_ARQUITECTURA);
    const hito = validar(HitoEntradaSchema, entrada);
    await this.cargar(id);
    await this.hitos.agregar(id, { ...hito, registrado_por: usuario.nombre });
    return this.detalle(id);
  }
}

export class BorrarHito extends LecturaProyecto {
  async ejecutar(actor: UsuarioSesion | null, id: number, hitoId: number): Promise<ProyectoDetalle> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.cargar(id);
    if (!(await this.hitos.borrar(id, hitoId))) throw noEncontrado("Ese hito no existe.");
    return this.detalle(id);
  }
}

/** La línea de tiempo no se guarda: se arma cada vez desde sus fuentes, así siempre refleja los datos actuales. */
export class VerLineaDeTiempo {
  constructor(
    private readonly repo: LectorProyectos,
    private readonly fuentes: readonly FuenteLineaDeTiempo[],
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(actor: UsuarioSesion | null, id: number): Promise<EventoLineaDeTiempo[]> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    const a = await this.repo.obtener(id);
    if (!a) throw proyectoInexistente();
    const hoy = hoyDe(this.reloj);
    const listas = await Promise.all(this.fuentes.map((f) => f.eventos(a, hoy)));
    return ordenarEventos(listas.flat());
  }
}
