import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Almacenamiento } from "../aplicacion/subirFoto.ts";

/** Guarda en una carpeta local ignorada por git. Para desarrollo y para un servidor con un solo disco. */
export class AlmacenamientoEnDisco implements Almacenamiento {
  private readonly carpeta: string;

  constructor(carpeta: string) {
    this.carpeta = resolve(carpeta);
  }

  async guardar(nombre: string, bytes: Buffer) {
    await mkdir(this.carpeta, { recursive: true });
    await writeFile(join(this.carpeta, nombre), bytes, { flag: "wx" });
  }

  async leer(nombre: string) {
    try {
      return await readFile(join(this.carpeta, nombre));
    } catch {
      return null;
    }
  }

  async existe(nombre: string) {
    try {
      return (await stat(join(this.carpeta, nombre))).isFile();
    } catch {
      return false;
    }
  }
}
