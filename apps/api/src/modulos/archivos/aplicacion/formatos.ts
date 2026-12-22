/** Formatos de archivo aceptados. El tipo se decide por los primeros bytes, nunca por la extensión. */
export interface Formato {
  ext: string;
  tipo: string;
  es(bytes: Buffer): boolean;
}

const JPG: Formato = {
  ext: "jpg",
  tipo: "image/jpeg",
  es: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
};
const PNG: Formato = {
  ext: "png",
  tipo: "image/png",
  es: (b) => b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
};
const WEBP: Formato = {
  ext: "webp",
  tipo: "image/webp",
  es: (b) =>
    b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};
export const PDF: Formato = {
  ext: "pdf",
  tipo: "application/pdf",
  es: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-",
};

/** MP4 (y MOV/M4V con la misma caja `ftyp`): los bytes 4 a 8 dicen "ftyp". */
const MP4: Formato = {
  ext: "mp4",
  tipo: "video/mp4",
  es: (b) => b.subarray(4, 8).toString("latin1") === "ftyp",
};
const WEBM: Formato = {
  ext: "webm",
  tipo: "video/webm",
  es: (b) => b.subarray(0, 4).equals(Buffer.from("1a45dfa3", "hex")),
};

export const FORMATOS_VIDEO: readonly Formato[] = [MP4, WEBM];
export const FORMATOS_FOTO: readonly Formato[] = [JPG, PNG, WEBP];
/** Comprobantes y fotos de obra: también PDF (facturas). */
export const FORMATOS_OBRA: readonly Formato[] = [JPG, PNG, WEBP, PDF];

export const detectarFormato = (bytes: Buffer, formatos: readonly Formato[]) =>
  formatos.find((f) => f.es(bytes));

export const formatoDelNombre = (nombre: string, formatos: readonly Formato[]) =>
  formatos.find((f) => nombre.endsWith(`.${f.ext}`));
