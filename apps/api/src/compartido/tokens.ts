import { createHash, randomBytes } from "node:crypto";

/** 32 bytes al azar en base64url (43 caracteres): sesiones y enlaces del portal del cliente. */
export const tokenAlAzar = () => randomBytes(32).toString("base64url");

/** Lo que se guarda en la base en lugar del token: una copia de la base no alcanza para entrar. */
export const hashDeToken = (token: string) => createHash("sha256").update(token).digest("hex");
