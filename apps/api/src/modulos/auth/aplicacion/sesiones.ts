import { createHash, randomBytes } from "node:crypto";
import type { Credenciales, Sesion as SesionPublica } from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import type { Reloj } from "../../../compartido/reloj.ts";
import { aUsuarioSesion, sesionVigente } from "../dominio/usuario.ts";
import type { Hasher, LimitadorIntentos, RepositorioSesiones, RepositorioUsuarios } from "./puertos.ts";

const tokenAlAzar = () => randomBytes(32).toString("base64url");
export const hashDeToken = (token: string) => createHash("sha256").update(token).digest("hex");

const credencialesInvalidas = () =>
  new ErrorDeDominio("Email o contraseña incorrectos.", "credenciales_invalidas", 401);

export class IniciarSesion {
  /** Hash de una contraseña cualquiera: si el email no existe se verifica igual, para tardar lo mismo. */
  private hashFalso: Promise<string> | null = null;

  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly sesiones: RepositorioSesiones,
    private readonly hasher: Hasher,
    private readonly limitador: LimitadorIntentos,
    private readonly reloj: Reloj,
  ) {}

  /** Devuelve el token para la cookie (sesión nueva en cada ingreso) y los datos de la sesión. */
  async ejecutar({ email, contrasena }: Credenciales): Promise<{ token: string; sesion: SesionPublica }> {
    const ahora = this.reloj.ahora();
    if (this.limitador.bloqueado(email, ahora)) {
      throw new ErrorDeDominio(
        "Demasiados intentos. Esperá 15 minutos y probá de nuevo.",
        "ingreso_bloqueado",
        429,
      );
    }
    const usuario = await this.usuarios.porEmail(email);
    this.hashFalso ??= this.hasher.hashear(tokenAlAzar());
    const valida = await this.hasher.verificar(usuario?.hash ?? (await this.hashFalso), contrasena);
    if (!usuario || !usuario.activo || !valida) {
      this.limitador.fallo(email, ahora);
      throw credencialesInvalidas();
    }
    this.limitador.exito(email);

    const token = tokenAlAzar();
    const csrf = tokenAlAzar();
    await this.sesiones.guardar({
      hashToken: hashDeToken(token),
      usuarioId: usuario.id,
      csrf,
      creadaEl: ahora,
      usadaEl: ahora,
    });
    return { token, sesion: { usuario: aUsuarioSesion(usuario), csrf } };
  }
}

export class ValidarSesion {
  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly sesiones: RepositorioSesiones,
    private readonly reloj: Reloj,
  ) {}

  /** null si el token no existe, venció o el usuario fue dado de baja. Cada uso extiende la inactividad. */
  async ejecutar(token: string | undefined): Promise<SesionPublica | null> {
    if (!token || token.length > 100) return null;
    const hash = hashDeToken(token);
    const sesion = await this.sesiones.obtener(hash);
    if (!sesion) return null;
    const ahora = this.reloj.ahora();
    const usuario = await this.usuarios.porId(sesion.usuarioId);
    if (!sesionVigente(sesion, ahora) || !usuario?.activo) {
      await this.sesiones.borrar(hash);
      return null;
    }
    // No hace falta escribir en cada pedido: alcanza con actualizar cada minuto.
    if (ahora.getTime() - sesion.usadaEl.getTime() > 60_000) await this.sesiones.marcarUso(hash, ahora);
    return { usuario: aUsuarioSesion(usuario), csrf: sesion.csrf };
  }
}

export class CerrarSesion {
  constructor(private readonly sesiones: RepositorioSesiones) {}

  async ejecutar(token: string | undefined): Promise<void> {
    if (token && token.length <= 100) await this.sesiones.borrar(hashDeToken(token));
  }
}
