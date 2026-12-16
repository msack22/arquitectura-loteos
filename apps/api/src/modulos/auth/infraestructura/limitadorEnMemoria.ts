import type { LimitadorIntentos } from "../aplicacion/puertos.ts";

/**
 * 5 intentos fallidos seguidos bloquean ese email 15 minutos. En memoria alcanza mientras la API sea un solo
 * proceso; si se escala a varios, este adaptador se cambia por uno en la base.
 */
export class LimitadorEnMemoria implements LimitadorIntentos {
  private readonly fallos = new Map<string, { cantidad: number; desde: number }>();

  constructor(
    private readonly maximo = 5,
    private readonly ventanaMs = 15 * 60 * 1000,
  ) {}

  bloqueado(clave: string, ahora: Date) {
    const f = this.fallos.get(clave);
    if (!f) return false;
    if (ahora.getTime() - f.desde > this.ventanaMs) {
      this.fallos.delete(clave);
      return false;
    }
    return f.cantidad >= this.maximo;
  }

  fallo(clave: string, ahora: Date) {
    const f = this.fallos.get(clave);
    if (!f || ahora.getTime() - f.desde > this.ventanaMs) {
      if (this.fallos.size > 10_000) this.fallos.clear(); // tope de memoria ante un ataque con muchos emails
      this.fallos.set(clave, { cantidad: 1, desde: ahora.getTime() });
    } else f.cantidad += 1;
  }

  exito(clave: string) {
    this.fallos.delete(clave);
  }
}
