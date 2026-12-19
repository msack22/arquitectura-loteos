import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { Boton } from "./Boton";
import estilos from "./VisorPdf.module.css";

/** Cuánto se acerca o aleja cada toque, y los límites (1 = la hoja entra justo de ancho). */
const PASO = 1.25;
const MINIMO = 0.5;
const MAXIMO = 4;

/**
 * pdf.js se baja recién cuando alguien abre un plano (pesa): el resto del panel no lo carga. El worker sale del
 * mismo sitio (sin CDN) y el PDF se pide con la cookie de la sesión, porque es privado.
 */
async function cargarPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

/** Visor de PDF en el navegador: páginas, zoom y descarga. Dibuja en un canvas (no ejecuta nada del PDF). */
export function VisorPdf({
  url,
  titulo,
  nombreDescarga,
}: {
  url: string;
  titulo: string;
  nombreDescarga: string;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [ancho, setAncho] = useState(0);

  // Abre el documento y lo cierra al salir. Para otra versión, quien lo usa cambia la `key` (arranca de cero).
  useEffect(() => {
    let vigente = true;
    let tarea: PDFDocumentLoadingTask | null = null;
    cargarPdfJs()
      .then((pdfjs) => {
        if (!vigente) return null;
        tarea = pdfjs.getDocument({ url, enableXfa: false });
        return tarea.promise;
      })
      .then((doc) => vigente && doc && setPdf(doc))
      .catch(() => vigente && setError(true));
    return () => {
      vigente = false;
      void tarea?.destroy();
    };
  }, [url]);

  // El ancho disponible: "ajustar al ancho" sigue al tamaño de la pantalla.
  useEffect(() => {
    const el = marco.current;
    if (!el) return;
    const observador = new ResizeObserver(([e]) => setAncho(Math.floor(e!.contentRect.width)));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  // Dibuja la página; si cambia algo a mitad de camino, cancela el dibujo anterior.
  useEffect(() => {
    if (!pdf || !ancho || !lienzo.current) return;
    let tarea: RenderTask | null = null;
    let vigente = true;
    void pdf.getPage(pagina).then((p) => {
      if (!vigente || !lienzo.current) return;
      const base = p.getViewport({ scale: 1 });
      const escala = (ancho / base.width) * zoom;
      const densidad = window.devicePixelRatio || 1;
      const vista = p.getViewport({ scale: escala * densidad });
      const c = lienzo.current;
      c.width = Math.floor(vista.width);
      c.height = Math.floor(vista.height);
      c.style.width = `${Math.floor(vista.width / densidad)}px`;
      c.style.height = `${Math.floor(vista.height / densidad)}px`;
      tarea = p.render({ canvas: c, viewport: vista });
      tarea.promise.catch(() => undefined);
    });
    return () => {
      vigente = false;
      tarea?.cancel();
    };
  }, [pdf, pagina, zoom, ancho]);

  const paginas = pdf?.numPages ?? 0;
  return (
    <div className={estilos.visor}>
      <div className={estilos.barra} role="toolbar" aria-label={`Controles del visor: ${titulo}`}>
        <div className={estilos.grupo}>
          <Boton
            variante="secundario"
            tamano="chico"
            onClick={() => setPagina((n) => n - 1)}
            disabled={pagina <= 1}
            aria-label="Página anterior"
          >
            ‹
          </Boton>
          <span aria-live="polite">{paginas ? `Página ${pagina} de ${paginas}` : "—"}</span>
          <Boton
            variante="secundario"
            tamano="chico"
            onClick={() => setPagina((n) => n + 1)}
            disabled={pagina >= paginas}
            aria-label="Página siguiente"
          >
            ›
          </Boton>
        </div>
        <div className={estilos.grupo}>
          <Boton
            variante="secundario"
            tamano="chico"
            onClick={() => setZoom((z) => Math.max(MINIMO, z / PASO))}
            disabled={zoom <= MINIMO}
            aria-label="Alejar"
          >
            −
          </Boton>
          <span>{Math.round(zoom * 100)} %</span>
          <Boton
            variante="secundario"
            tamano="chico"
            onClick={() => setZoom((z) => Math.min(MAXIMO, z * PASO))}
            disabled={zoom >= MAXIMO}
            aria-label="Acercar"
          >
            +
          </Boton>
          <Boton variante="fantasma" tamano="chico" onClick={() => setZoom(1)} disabled={zoom === 1}>
            Ajustar al ancho
          </Boton>
          <a className={estilos.descarga} href={url} download={nombreDescarga}>
            Descargar
          </a>
        </div>
      </div>
      <div ref={marco} className={estilos.hoja} tabIndex={0} aria-label={titulo} role="region">
        {error ? (
          <p className={estilos.mensaje} role="alert">
            No se pudo abrir el PDF. Probá descargarlo.
          </p>
        ) : !pdf ? (
          <p className={estilos.mensaje} role="status">
            Abriendo el plano…
          </p>
        ) : null}
        <canvas ref={lienzo} className={estilos.lienzo} hidden={!pdf || error} aria-hidden="true" />
      </div>
    </div>
  );
}
