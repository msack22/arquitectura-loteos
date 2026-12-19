import { nombreAsiento, type TipoAsiento } from "@asociados/shared";
import { fechaEnArgentina } from "../../../compartido/reloj.ts";
import {
  ANCHO,
  dato,
  documentoConMarca,
  fecha,
  GRIS_LINEA,
  GRIS_SUAVE,
  GRIS_TEXTO,
  PIE,
  pieDePagina,
  ROJO,
} from "../../../compartido/pdfMarca.ts";
import type { DocumentoLibroObra, GeneradorPdfLibroObra } from "../aplicacion/puertos.ts";

const TITULO: Record<TipoAsiento, string> = {
  orden_servicio: "Órdenes de servicio",
  nota_pedido: "Notas de pedido",
};

/** Adapter: el libro de obra (órdenes de servicio y notas de pedido) con pdfkit y la marca del estudio. */
export class PdfkitLibroObra implements GeneradorPdfLibroObra {
  async libro({ proyecto, asientos, hoy }: DocumentoLibroObra): Promise<Buffer> {
    const { doc, listo } = documentoConMarca(`Libro de obra · ${proyecto.nombre}`, "LIBRO DE OBRA");

    doc
      .fillColor(GRIS_TEXTO)
      .font("Helvetica-Bold")
      .fontSize(16)
      .text(proyecto.nombre, 50, 92, { width: ANCHO });
    doc.moveDown(0.4);
    dato(doc, "Cliente", proyecto.cliente);
    dato(doc, "Ubicación", proyecto.ubicacion);
    dato(doc, "Emitido", fecha(hoy));

    for (const tipo of ["orden_servicio", "nota_pedido"] as const) {
      const delTipo = asientos.filter((a) => a.tipo === tipo);
      if (doc.y > PIE - 120) doc.addPage();
      doc.moveDown(1.2);
      doc.font("Helvetica-Bold").fontSize(12).fillColor(ROJO).text(TITULO[tipo], 50, doc.y, { width: ANCHO });
      doc.moveDown(0.3);
      if (delTipo.length === 0) {
        doc.font("Helvetica").fontSize(9).fillColor(GRIS_SUAVE).text("Sin asientos.", { width: ANCHO });
        continue;
      }
      for (const a of delTipo) {
        const alto = doc.heightOfString(a.texto, { width: ANCHO }) + 60;
        if (doc.y + Math.min(alto, 200) > PIE - 20) doc.addPage();
        const y = doc.y + 6;
        doc
          .moveTo(50, y)
          .lineTo(50 + ANCHO, y)
          .strokeColor(GRIS_LINEA)
          .lineWidth(0.6)
          .stroke();
        doc.font("Helvetica-Bold").fontSize(10).fillColor(GRIS_TEXTO);
        doc.text(`${nombreAsiento(a)} · ${a.asunto}`, 50, y + 8, { width: ANCHO - 90 });
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(GRIS_SUAVE)
          .text(fecha(a.fecha), 50 + ANCHO - 90, y + 9, {
            width: 90,
            align: "right",
          });
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor(GRIS_SUAVE)
          .text(`Emitida por ${a.emitido_por}`, 50, doc.y + 2);
        doc.moveDown(0.4);
        if (a.anulacion) {
          doc
            .font("Helvetica-Bold")
            .fontSize(9)
            .fillColor(ROJO)
            .text(
              `ANULADA el ${fecha(fechaEnArgentina(new Date(a.anulacion.el)))} por ${a.anulacion.por}: ${a.anulacion.motivo}`,
              { width: ANCHO },
            );
          doc.moveDown(0.3);
        }
        doc
          .font("Helvetica")
          .fontSize(9.5)
          .fillColor(a.anulacion ? GRIS_SUAVE : GRIS_TEXTO)
          .text(a.texto, { width: ANCHO });
        doc.moveDown(0.6);
      }
    }
    pieDePagina(doc, `Libro de obra · ${proyecto.nombre}`);
    doc.end();
    return listo;
  }
}
