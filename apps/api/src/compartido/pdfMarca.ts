import type { Moneda } from "@asociados/shared";
import PDFDocument from "pdfkit";

// Colores de la marca del estudio (los mismos del sitio: apps/web/src/estilos/tokens.css).
export const ROJO = "#b30d09";
export const GRIS_TEXTO = "#3b3b3a";
export const GRIS_SUAVE = "#6f6f6e";
export const GRIS_FONDO = "#f3f4f4";
export const GRIS_LINEA = "#dadbdc";
/** Ancho útil (A4 con márgenes de 50) y altura del pie. */
export const ANCHO = 495;
export const PIE = 780;

export const numero = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
export const importe = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fecha = (iso: string) => iso.split("-").reverse().join("/");
export const dinero = (monto: number, moneda: Moneda) =>
  `${moneda === "USD" ? "US$" : "$"} ${importe.format(monto)}`;

/** Un A4 con la franja roja del estudio arriba. `listo` resuelve con los bytes cuando se llama a `doc.end()`. */
export function documentoConMarca(titulo: string, etiqueta: string) {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 40, left: 50, right: 50 },
    bufferPages: true,
    info: { Title: titulo, Author: "Asociados", Creator: "Asociados" },
  });
  const partes: Buffer[] = [];
  doc.on("data", (b: Buffer) => partes.push(b));
  const listo = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(partes))));

  doc.rect(0, 0, doc.page.width, 70).fill(ROJO);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(22).text("ASOCIADOS", 50, 22);
  doc.font("Helvetica").fontSize(9).text("Arquitectura e ingeniería · Gualeguaychú, Entre Ríos", 50, 48);
  doc.font("Helvetica-Bold").fontSize(10).text(etiqueta, 300, 30, { width: 245, align: "right" });
  return { doc, listo };
}

/** Línea "Etiqueta: valor" del bloque de datos. */
export function dato(doc: PDFKit.PDFDocument, etiqueta: string, valor: string) {
  doc.font("Helvetica-Bold").fontSize(9).fillColor(GRIS_SUAVE).text(`${etiqueta}: `, { continued: true });
  doc.font("Helvetica").fillColor(GRIS_TEXTO).text(valor);
}

/** El pie con el nombre del documento y "Página x de y" en todas las hojas. Va justo antes de `doc.end()`. */
export function pieDePagina(doc: PDFKit.PDFDocument, texto: string) {
  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(paginas.start + i);
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(GRIS_SUAVE)
      .text(texto, 50, PIE, { width: 300, lineBreak: false, ellipsis: true })
      .text(`Página ${i + 1} de ${paginas.count}`, 395, PIE, {
        width: 150,
        align: "right",
        lineBreak: false,
      });
  }
}
