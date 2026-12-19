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

export const FORMATOS_FOTO: readonly Formato[] = [JPG, PNG, WEBP];
/** Comprobantes y fotos de obra: también PDF (facturas). */
export const FORMATOS_OBRA: readonly Formato[] = [JPG, PNG, WEBP, PDF];

export const detectarFormato = (bytes: Buffer, formatos: readonly Formato[]) =>
  formatos.find((f) => f.es(bytes));

export const formatoDelNombre = (nombre: string, formatos: readonly Formato[]) =>
  formatos.find((f) => nombre.endsWith(`.${f.ext}`));
