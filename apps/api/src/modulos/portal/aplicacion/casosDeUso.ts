import {
  NOMBRE_FOTO_VISITA,
  ROLES_ARQUITECTURA,
  TOKEN_PORTAL,
  type AccesoPortal,
  type AccesoPortalCreado,
  type PortalCliente,
  type UsuarioSesion,
} from "@asociados/shared";
import { noEncontrado } from "../../../compartido/errores.ts";
import { exigirRol } from "../../../compartido/permisos.ts";
import type { Reloj } from "../../../compartido/reloj.ts";
import { hashDeToken, tokenAlAzar } from "../../../compartido/tokens.ts";
import type {
  AccesoGuardado,
  AvanceDeProyectos,
  CertificadosParaElCliente,
  LectorFotos,
  RepositorioAccesosPortal,
  VisitasParaElCliente,
} from "./puertos.ts";

export interface DependenciasPortal {
  accesos: RepositorioAccesosPortal;
  avance: AvanceDeProyectos;
  certificados: CertificadosParaElCliente;
  visitas: VisitasParaElCliente;
  fotos: LectorFotos;
  reloj: Reloj;
}

const proyectoInexistente = () => noEncontrado("Ese proyecto no existe.");
/** El mismo mensaje para un token mal escrito, uno que nunca existió y uno revocado: no da pistas. */
const enlaceInvalido = () =>
  noEncontrado("Este enlace no existe o ya no está activo. Pedile uno nuevo al estudio.");

const aPublico = (a: AccesoGuardado | null): AccesoPortal =>
  a
    ? { activo: true, creado_el: a.creado_el, creado_por: a.creado_por }
    : { activo: false, creado_el: null, creado_por: null };

abstract class CasoPortal {
  constructor(protected readonly d: DependenciasPortal) {}

  protected async exigirProyecto(proyectoId: number) {
    if (!(await this.d.avance.avance(proyectoId))) throw proyectoInexistente();
  }

  /** El proyecto del token, o 404. El token se compara por su hash: nunca se guarda ni se escribe en los logs. */
  protected async proyectoDelToken(token: string): Promise<number> {
    if (!TOKEN_PORTAL.test(token)) throw enlaceInvalido();
    const acceso = await this.d.accesos.porHash(hashDeToken(token));
    if (!acceso) throw enlaceInvalido();
    return acceso.proyecto_id;
  }
}

/** Panel: si el proyecto tiene enlace activo (sin el token, que no se guarda). */
export class VerAccesoPortal extends CasoPortal {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<AccesoPortal> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    return aPublico(await this.d.accesos.delProyecto(proyectoId));
  }
}

/** Panel: genera un enlace nuevo. Si ya había uno, lo reemplaza. El token se devuelve esta única vez. */
export class GenerarAccesoPortal extends CasoPortal {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<AccesoPortalCreado> {
    const quien = exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    const token = tokenAlAzar();
    const acceso: AccesoGuardado = {
      proyecto_id: proyectoId,
      token_hash: hashDeToken(token),
      creado_el: this.d.reloj.ahora().toISOString(),
      creado_por: quien.nombre,
    };
    await this.d.accesos.guardar(acceso);
    return { ...aPublico(acceso), token };
  }
}

/** Panel: el enlace deja de andar. */
export class RevocarAccesoPortal extends CasoPortal {
  async ejecutar(actor: UsuarioSesion | null, proyectoId: number): Promise<void> {
    exigirRol(actor, ROLES_ARQUITECTURA);
    await this.exigirProyecto(proyectoId);
    await this.d.accesos.revocar(proyectoId);
  }
}

/** Público, con el token: lo que ve el cliente. */
export class VerPortal extends CasoPortal {
  async ejecutar(token: string): Promise<PortalCliente> {
    const proyectoId = await this.proyectoDelToken(token);
    const [avance, certificados, visitas] = await Promise.all([
      this.d.avance.avance(proyectoId),
      this.d.certificados.emitidos(proyectoId),
      this.d.visitas.visibles(proyectoId),
    ]);
    if (!avance) throw enlaceInvalido();
    return { ...avance, certificados, visitas, actualizado_el: this.d.reloj.ahora().toISOString() };
  }
}

const TIPOS_FOTO = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Público, con el token: una foto, solo si es de una visita que el cliente puede ver. */
export class FotoDelPortal extends CasoPortal {
  async ejecutar(token: string, archivo: string): Promise<{ bytes: Buffer; tipo: string }> {
    const proyectoId = await this.proyectoDelToken(token);
    if (!NOMBRE_FOTO_VISITA.test(archivo)) throw noEncontrado();
    const visitas = await this.d.visitas.visibles(proyectoId);
    if (!visitas.some((v) => v.fotos.some((f) => f.archivo === archivo))) throw noEncontrado();
    const bytes = await this.d.fotos.leer(archivo);
    if (!bytes) throw noEncontrado();
    const extension = archivo.split(".").pop() as keyof typeof TIPOS_FOTO;
    return { bytes, tipo: TIPOS_FOTO[extension] };
  }
}
