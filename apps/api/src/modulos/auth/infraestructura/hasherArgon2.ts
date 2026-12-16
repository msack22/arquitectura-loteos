import argon2 from "argon2";
import type { Hasher } from "../aplicacion/puertos.ts";

/** argon2id con los parámetros recomendados por OWASP (19 MiB, 2 pasadas). */
export class HasherArgon2 implements Hasher {
  hashear(contrasena: string) {
    return argon2.hash(contrasena, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  }

  async verificar(hash: string, contrasena: string) {
    try {
      return await argon2.verify(hash, contrasena);
    } catch {
      return false;
    }
  }
}
