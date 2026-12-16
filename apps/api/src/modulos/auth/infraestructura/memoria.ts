import type { Rol } from "@asociados/shared";
import type { Sesion, Usuario } from "../dominio/usuario.ts";
import type { RepositorioSesiones, RepositorioUsuarios } from "../aplicacion/puertos.ts";

export class UsuariosEnMemoria implements RepositorioUsuarios {
  private readonly lista: Usuario[] = [];

  async porEmail(email: string) {
    return this.lista.find((u) => u.email === email) ?? null;
  }

  async porId(id: number) {
    return this.lista.find((u) => u.id === id) ?? null;
  }

  async crear(datos: { email: string; nombre: string; rol: Rol; hash: string }) {
    if (this.lista.some((u) => u.email === datos.email)) throw new Error("email repetido");
    const usuario: Usuario = { id: this.lista.length + 1, activo: true, ...datos };
    this.lista.push(usuario);
    return usuario;
  }
}

export class SesionesEnMemoria implements RepositorioSesiones {
  private readonly porHash = new Map<string, Sesion>();

  async guardar(sesion: Sesion) {
    this.porHash.set(sesion.hashToken, { ...sesion });
  }

  async obtener(hash: string) {
    const s = this.porHash.get(hash);
    return s ? { ...s } : null;
  }

  async marcarUso(hash: string, cuando: Date) {
    const s = this.porHash.get(hash);
    if (s) s.usadaEl = cuando;
  }

  async borrar(hash: string) {
    this.porHash.delete(hash);
  }
}
