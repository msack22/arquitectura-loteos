import type { Propiedad } from "@asociados/shared";
import type { DatosPropiedad, RepositorioPropiedades } from "../aplicacion/puertos.ts";

export class PropiedadesEnMemoria implements RepositorioPropiedades {
  private readonly lista: Propiedad[] = [];

  async listar() {
    return structuredClone(this.lista);
  }

  async obtener(id: number) {
    const p = this.lista.find((x) => x.id === id);
    return p ? structuredClone(p) : null;
  }

  async crear(datos: DatosPropiedad) {
    const id = Math.max(0, ...this.lista.map((p) => p.id)) + 1;
    const p: Propiedad = { ...structuredClone(datos), id };
    this.lista.push(p);
    return structuredClone(p);
  }

  async actualizar(id: number, datos: DatosPropiedad) {
    const i = this.lista.findIndex((p) => p.id === id);
    if (i < 0) return null;
    this.lista[i] = { ...structuredClone(datos), id };
    return structuredClone(this.lista[i]!);
  }
}
