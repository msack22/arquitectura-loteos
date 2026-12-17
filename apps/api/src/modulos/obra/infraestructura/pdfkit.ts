import {
  ANCHO,
  dato,
  dinero,
  documentoConMarca,
  fecha,
  GRIS_FONDO,
  GRIS_LINEA,
  GRIS_SUAVE,
  GRIS_TEXTO,
  numero,
  PIE,
  pieDePagina,
  ROJO,
} from "../../../compartido/pdfMarca.ts";
import type { DocumentoCertificado, GeneradorPdfCertificado } from "../aplicacion/puertos.ts";

/** Columnas de la tabla: x y ancho, en puntos. */
const COL = {
  rubro: { x: 50, w: 175 },
  precio: { x: 225, w: 82 },
  anterior: { x: 307, w: 54 },
  avance: { x: 361, w: 54 },
  acumulado: { x: 415, w: 54 },
  monto: { x: 469, w: 76 },
};
const pct = (n: number) => `${numero.format(n)} %`;

/** Adapter: el certificado de avance para el cliente, con pdfkit y la marca del estudio. */
export class PdfkitCertificados implements GeneradorPdfCertificado {
  async certificado({ proyecto, certificado: c, fotos }: DocumentoCertificado): Promise<Buffer> {
    const titulo = `Certificado de avance n.º ${c.numero}`;
    const { doc, listo } = documentoConMarca(titulo, `CERTIFICADO DE AVANCE N.º ${c.numero}`);

    doc.fillColor(GRIS_TEXTO).font("Helvetica-Bold").fontSize(16).text(c.presupuesto.titulo, 50, 92, {
      width: ANCHO,
    });
    doc.moveDown(0.4);
    dato(doc, "Proyecto", proyecto.nombre);
    dato(doc, "Cliente", proyecto.cliente);
    dato(doc, "Ubicación", proyecto.ubicacion);
    dato(doc, "Fecha", fecha(c.emitido_el ?? c.fecha));
    dato(doc, "Presupuesto", `versión ${c.version_numero} aprobada`);
    if (c.estado === "borrador") dato(doc, "Estado", "Borrador: no es válido para cobrar");

    // Tabla por rubro (solo los que tienen precio)
    let y = doc.y + 14;
    const celda = (texto: string, col: { x: number; w: number }, align: "left" | "right" = "left") =>
      doc.text(texto, col.x + 3, y + 4, { width: col.w - 6, align, lineBreak: false, ellipsis: true });
    const encabezado = () => {
      doc.rect(50, y, ANCHO, 26).fill(GRIS_TEXTO);
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7.5);
      celda("Rubro", COL.rubro);
      celda("Precio del rubro", COL.precio, "right");
      celda("Anterior", COL.anterior, "right");
      celda("Este período", COL.avance, "right");
      celda("Acumulado", COL.acumulado, "right");
      celda("A cobrar", COL.monto, "right");
      y += 26;
    };
    const nuevaPaginaSiHaceFalta = (alto: number) => {
      if (y + alto > PIE - 20) {
        doc.addPage();
        y = 50;
        encabezado();
      }
    };
    encabezado();
    c.rubros
      .filter((r) => r.precio > 0)
      .forEach((r, i) => {
        nuevaPaginaSiHaceFalta(18);
        if (i % 2 === 1) doc.rect(50, y, ANCHO, 18).fill(GRIS_FONDO);
        doc.font("Helvetica").fontSize(8.5).fillColor(GRIS_TEXTO);
        celda(r.nombre, COL.rubro);
        celda(dinero(r.precio, c.moneda), COL.precio, "right");
        celda(pct(r.anterior_pct), COL.anterior, "right");
        doc.font(r.avance_pct > 0 ? "Helvetica-Bold" : "Helvetica");
        celda(pct(r.avance_pct), COL.avance, "right");
        doc.font("Helvetica");
        celda(pct(r.acumulado_pct), COL.acumulado, "right");
        celda(dinero(r.monto, c.moneda), COL.monto, "right");
        y += 18;
        doc.moveTo(50, y).lineTo(545, y).lineWidth(0.5).strokeColor(GRIS_LINEA).stroke();
      });

    // Totales
    const avanceObra = c.total_obra > 0 ? (c.acumulado / c.total_obra) * 100 : 0;
    const filas: [string, string, boolean?][] = [
      ["Total de la obra", dinero(c.total_obra, c.moneda)],
      [`Certificado hasta este (${pct(Math.round(avanceObra * 100) / 100)})`, dinero(c.acumulado, c.moneda)],
      ["Saldo por certificar", dinero(Math.max(0, c.total_obra - c.acumulado), c.moneda)],
      ["A cobrar con este certificado", dinero(c.monto, c.moneda), true],
    ];
    y += 12;
    nuevaPaginaSiHaceFalta(filas.length * 18 + 30);
    for (const [etiqueta, valor, fuerte] of filas) {
      if (fuerte) doc.rect(245, y, 300, 22).fill(ROJO);
      doc
        .font(fuerte ? "Helvetica-Bold" : "Helvetica")
        .fontSize(fuerte ? 10.5 : 9)
        .fillColor(fuerte ? "#ffffff" : GRIS_TEXTO);
      doc.text(etiqueta, 251, y + (fuerte ? 6 : 4), { width: 190, lineBreak: false });
      doc.text(valor, 435, y + (fuerte ? 6 : 4), { width: 104, align: "right", lineBreak: false });
      y += fuerte ? 22 : 18;
    }

    doc.x = 50;
    doc.y = y + 16;
    if (c.nota) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(GRIS_TEXTO).text("Observaciones", { width: ANCHO });
      doc.font("Helvetica").fontSize(9).text(c.nota, { width: ANCHO });
      doc.moveDown(0.6);
    }
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRIS_SUAVE)
      .text(
        "El avance se mide por rubro sobre la versión aprobada del presupuesto. El monto a cobrar es la diferencia " +
          "entre el avance acumulado y el del certificado anterior.",
        { width: ANCHO },
      );

    // Fotos de respaldo: dos por fila, en hojas aparte
    if (fotos.length > 0) {
      const ancho = 240;
      const alto = 180;
      doc.addPage();
      doc.font("Helvetica-Bold").fontSize(12).fillColor(GRIS_TEXTO).text("Fotos de respaldo", 50, 50);
      let fy = 76;
      fotos.forEach((foto, i) => {
        const columna = i % 2;
        if (columna === 0 && i > 0) fy += alto + 16;
        if (columna === 0 && fy + alto > PIE - 20) {
          doc.addPage();
          fy = 50;
        }
        const x = 50 + columna * (ancho + 15);
        try {
          doc.image(foto, x, fy, { fit: [ancho, alto], align: "center", valign: "center" });
        } catch {
          // Una foto dañada no impide emitir el certificado.
          doc.rect(x, fy, ancho, alto).lineWidth(0.5).strokeColor(GRIS_LINEA).stroke();
        }
      });
    }

    pieDePagina(doc, `${c.presupuesto.titulo} · ${titulo}`);
    doc.end();
    return listo;
  }
}
