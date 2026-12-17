import { ETIQUETA_UNIDAD, textoDinero } from "@asociados/shared";
import {
  ANCHO,
  dato as datoEn,
  dinero,
  documentoConMarca,
  fecha,
  GRIS_FONDO,
  GRIS_LINEA,
  GRIS_SUAVE,
  GRIS_TEXTO,
  importe,
  numero,
  PIE,
  pieDePagina,
  ROJO,
} from "../../../compartido/pdfMarca.ts";
import type { DocumentoPresupuesto, GeneradorPdf } from "../aplicacion/puertos.ts";

/** Columnas de la tabla: x y ancho, en puntos (A4 con márgenes de 50). */
const COL = {
  item: { x: 50, w: 32 },
  descripcion: { x: 82, w: 213 },
  unidad: { x: 295, w: 35 },
  cantidad: { x: 330, w: 55 },
  unitario: { x: 385, w: 75 },
  subtotal: { x: 460, w: 85 },
};

/** Adapter: arma el PDF con pdfkit (fuentes estándar, sin archivos externos). */
export class PdfkitPresupuestos implements GeneradorPdf {
  async presupuesto({ proyecto, titulo, version: v }: DocumentoPresupuesto): Promise<Buffer> {
    const { doc, listo } = documentoConMarca(
      `${titulo} — versión ${v.numero}`,
      `PRESUPUESTO · VERSIÓN ${v.numero}`,
    );

    doc.fillColor(GRIS_TEXTO).font("Helvetica-Bold").fontSize(16).text(titulo, 50, 92, { width: ANCHO });
    doc.moveDown(0.4);
    const dato = (etiqueta: string, valor: string) => datoEn(doc, etiqueta, valor);
    dato("Proyecto", proyecto.nombre);
    dato("Cliente", proyecto.cliente);
    dato("Ubicación", proyecto.ubicacion);
    dato("Precios al", fecha(v.fecha));
    dato("Moneda", v.moneda === "USD" ? "Dólares estadounidenses" : "Pesos argentinos");
    if (v.tipo_cambio) {
      dato(
        "Tipo de cambio",
        `$ ${numero.format(v.tipo_cambio.ars_por_usd)} por dólar al ${fecha(v.tipo_cambio.fecha)}`,
      );
    }

    // Tabla
    let y = doc.y + 14;
    const nuevaPaginaSiHaceFalta = (alto: number) => {
      if (y + alto > PIE - 20) {
        doc.addPage();
        y = 50;
        encabezadoTabla();
      }
    };
    const celda = (texto: string, col: { x: number; w: number }, align: "left" | "right" = "left") =>
      doc.text(texto, col.x + 3, y + 4, { width: col.w - 6, align, lineBreak: false, ellipsis: true });
    const encabezadoTabla = () => {
      doc.rect(50, y, ANCHO, 18).fill(GRIS_TEXTO);
      doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8);
      celda("Ítem", COL.item);
      celda("Descripción", COL.descripcion);
      celda("Unid.", COL.unidad);
      celda("Cantidad", COL.cantidad, "right");
      celda("P. unitario", COL.unitario, "right");
      celda("Subtotal", COL.subtotal, "right");
      y += 18;
    };
    encabezadoTabla();

    v.rubros.forEach((r, ir) => {
      nuevaPaginaSiHaceFalta(36);
      doc.rect(50, y, ANCHO, 18).fill(GRIS_FONDO);
      doc.fillColor(ROJO).font("Helvetica-Bold").fontSize(9);
      celda(String(ir + 1), COL.item);
      doc.fillColor(GRIS_TEXTO);
      doc.text(r.nombre, COL.descripcion.x + 3, y + 4, { width: 300, lineBreak: false, ellipsis: true });
      celda(dinero(r.total, v.moneda), COL.subtotal, "right");
      y += 18;
      doc.font("Helvetica").fontSize(8.5).fillColor(GRIS_TEXTO);
      r.items.forEach((i, ii) => {
        const alto = Math.max(16, doc.heightOfString(i.descripcion, { width: COL.descripcion.w - 6 }) + 8);
        nuevaPaginaSiHaceFalta(alto);
        doc.font("Helvetica").fontSize(8.5).fillColor(GRIS_TEXTO);
        celda(`${ir + 1}.${ii + 1}`, COL.item);
        doc.text(i.descripcion, COL.descripcion.x + 3, y + 4, { width: COL.descripcion.w - 6 });
        celda(ETIQUETA_UNIDAD[i.unidad], COL.unidad);
        celda(numero.format(i.cantidad), COL.cantidad, "right");
        celda(importe.format(i.precio_unitario), COL.unitario, "right");
        celda(importe.format(i.subtotal), COL.subtotal, "right");
        y += alto;
        doc.moveTo(50, y).lineTo(545, y).lineWidth(0.5).strokeColor(GRIS_LINEA).stroke();
      });
    });

    // Totales
    const t = v.totales;
    const filas: [string, string, boolean?][] = [
      ["Costo directo", dinero(t.costo_directo, v.moneda)],
      ...(v.gastos_generales_pct > 0
        ? [
            [
              `Gastos generales y beneficio (${numero.format(v.gastos_generales_pct)} %)`,
              dinero(t.gastos_generales, v.moneda),
            ] as [string, string],
          ]
        : []),
      ...(v.iva_pct > 0
        ? [[`IVA (${numero.format(v.iva_pct)} %)`, dinero(t.iva, v.moneda)] as [string, string]]
        : []),
      ["Total", dinero(t.total, v.moneda), true],
    ];
    y += 12;
    nuevaPaginaSiHaceFalta(filas.length * 18 + 40);
    for (const [etiqueta, valor, fuerte] of filas) {
      if (fuerte) doc.rect(265, y, 280, 22).fill(ROJO);
      doc
        .font(fuerte ? "Helvetica-Bold" : "Helvetica")
        .fontSize(fuerte ? 11 : 9)
        .fillColor(fuerte ? "#ffffff" : GRIS_TEXTO);
      doc.text(etiqueta, 271, y + (fuerte ? 6 : 4), { width: 180, lineBreak: false });
      doc.text(valor, 445, y + (fuerte ? 6 : 4), { width: 94, align: "right", lineBreak: false });
      y += fuerte ? 22 : 18;
    }
    if (t.equivalente) {
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(GRIS_SUAVE)
        .text(`Equivale a ${textoDinero(t.equivalente)} con el tipo de cambio indicado.`, 265, y + 4, {
          width: 280,
          align: "right",
        });
      y += 16;
    }

    // Notas y condiciones
    doc.x = 50;
    doc.y = y + 16;
    if (v.notas) {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(GRIS_TEXTO).text("Notas", { width: ANCHO });
      doc.font("Helvetica").fontSize(9).text(v.notas, { width: ANCHO });
      doc.moveDown(0.6);
    }
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor(GRIS_SUAVE)
      .text(
        `Los precios corresponden al ${fecha(v.fecha)}. Pueden actualizarse por el Índice del Costo de la ` +
          "Construcción (INDEC) o el índice de la Cámara Argentina de la Construcción hasta la firma del contrato.",
        { width: ANCHO },
      );

    pieDePagina(doc, `${titulo} · versión ${v.numero}`);
    doc.end();
    return listo;
  }
}
