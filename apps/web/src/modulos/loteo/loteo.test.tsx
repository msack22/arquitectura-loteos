import { LoteoGeoJSONSchema } from "@asociados/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../../pruebas/renderizar";
import { MapaLoteo } from "./componentes/MapaLoteo";
import { avisarLotes } from "../../datos/asistente";
import { cargarConfiguracion, reiniciarConfiguracion } from "../../datos/configuracion";
import { proyectarAPlano, recortarSegmento } from "./geometria";
import { Mapa3D } from "./mapa3d/Mapa3D";

vi.mock("./mapa3d/Mapa3D", () => ({ Mapa3D: { crear: vi.fn() } }));
const visor360 = vi.hoisted(() => ({ setPanorama: vi.fn(), destroy: vi.fn() }));
vi.mock("@photo-sphere-viewer/core", () => ({
  Viewer: vi.fn(function Viewer() {
    return visor360;
  }),
}));

const geojson = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/pruebas/lotes-ejemplo.geojson"), "utf8"), // vitest corre desde apps/web
) as unknown;
const loteo = LoteoGeoJSONSchema.parse(geojson);
const conPanoramas = {
  ...(geojson as object),
  loteo: {
    ...loteo.loteo,
    panoramas: [
      { id: "entrada", titulo: "Entrada al loteo", url: "/panoramas/entrada.jpg", lat: -33.01, lon: -58.57 },
      { id: "plaza", titulo: "Plaza central", url: "/panoramas/plaza.jpg", lat: -33.011, lon: -58.571 },
    ],
  },
};

const VIDEO = "/api/archivos/videos/00000000-0000-4000-8000-000000000001.webm";
const conVideo = (modo: "video_y_mapa" | "video") => ({
  ...(geojson as object),
  loteo: { ...loteo.loteo, presentacion: { modo, video: VIDEO } },
});
const RESPUESTAS: Record<string, unknown> = {
  "/api/loteos/1": geojson,
  "/api/loteos/2": conPanoramas,
  "/api/loteos/3": conVideo("video_y_mapa"),
  "/api/loteos/4": conVideo("video"),
};

function simularServidor() {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url in RESPUESTAS
          ? new Response(JSON.stringify(RESPUESTAS[url]), { headers: { "content-type": "application/json" } })
          : new Response("", { status: 404 }), // sin config.js
      ),
    ),
  );
}

const mapaSimulado = () => ({
  prepararInicio: vi.fn().mockResolvedValue(undefined),
  animacionInicial: vi.fn(),
  elegir: vi.fn(),
  redibujar: vi.fn(),
  destruir: vi.fn(),
  salirDeVistaDesdeLote: vi.fn(),
});

beforeEach(() => {
  reiniciarConfiguracion();
  simularServidor();
  window.ASOCIADOS_CONFIG = { googleMapsKey: "", whatsapp: "+54 9 0000 00-0000" };
  vi.mocked(Mapa3D.crear).mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete window.ASOCIADOS_CONFIG;
  window.history.replaceState(null, "", "/");
});

describe("geometría del plano", () => {
  it("proyecta todos los lotes dentro del lienzo, con el norte arriba", () => {
    const plano = proyectarAPlano(loteo.features, 1000, 16);
    expect(plano.poligonos).toHaveLength(24);
    const ys = (id: string) => plano.poligonos.find((p) => p.id === id)!.centro[1];
    // La manzana 2 está al norte de la 1: en pantalla, más arriba (y menor).
    expect(ys("M2-L01")).toBeLessThan(ys("M1-L01"));
    for (const p of plano.poligonos)
      for (const par of p.puntos.split(" ")) {
        const [x, y] = par.split(",").map(Number);
        expect(x).toBeGreaterThanOrEqual(15.9);
        expect(x).toBeLessThanOrEqual(984.1);
        expect(y).toBeLessThanOrEqual(plano.alto);
      }
  });
});

describe("calles del plano", () => {
  const calles = [
    // Corta el loteo de oeste a este, de largo de sobra: se recorta al recuadro.
    {
      nombre: "Avenida Larga",
      tipo: "principal" as const,
      puntos: [
        [-58.7, -33.0277],
        [-58.4, -33.0277],
      ] as [number, number][],
    },
    // Muy lejos: no se dibuja.
    {
      nombre: "Calle Lejana",
      tipo: "comun" as const,
      puntos: [
        [-58.0, -32.0],
        [-58.1, -32.0],
      ] as [number, number][],
    },
  ];

  it("recorta segmentos al recuadro y descarta los de afuera", () => {
    expect(recortarSegmento([-10, 50], [110, 50], 100, 100)).toMatchObject({
      desde: [0, 50],
      hasta: [100, 50],
      cortaInicio: true,
      cortaFin: true,
    });
    expect(recortarSegmento([10, 10], [20, 20], 100, 100)).toMatchObject({
      cortaInicio: false,
      cortaFin: false,
    });
    expect(recortarSegmento([-10, -10], [-5, 200], 100, 100)).toBeNull();
  });

  it("suma el entorno, dibuja solo las calles cercanas y nombra cada una una vez, de izquierda a derecha", () => {
    const sin = proyectarAPlano(loteo.features, 1000, 16);
    const con = proyectarAPlano(loteo.features, 1000, 16, calles);
    expect(sin.tramos).toEqual([]);
    expect(con.tamanoTexto).toBeLessThan(sin.tamanoTexto); // entra un poco del barrio: los lotes se achican
    expect(con.tramos).toHaveLength(1);
    expect(con.tramos[0]!.principal).toBe(true);
    expect(con.rotulos.map((r) => r.texto)).toEqual(["Avenida Larga"]);
    const [x0, x1] = [...con.rotulos[0]!.d.matchAll(/[ML](-?[\d.]+),/g)].map((m) => Number(m[1]));
    expect(x0).toBeLessThan(x1!);
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(1000);
  });

  it("en el plano se ven los nombres de las calles y el crédito de los datos", async () => {
    RESPUESTAS["/api/loteos/5"] = {
      ...(geojson as object),
      loteo: { ...loteo.loteo, calles, credito_calles: "Calles © colaboradores de OpenStreetMap" },
    };
    const { container } = renderizar(<MapaLoteo propiedadId={5} />);
    expect(await screen.findByText("Calles © colaboradores de OpenStreetMap")).toBeInTheDocument();
    expect(container.querySelector("textPath")).toHaveTextContent("Avenida Larga");
    expect(screen.queryByText("Calle Lejana")).toBeNull();
  });
});

describe("configuración", () => {
  it("toma la clave de ?key= solo en desarrollo", async () => {
    window.history.replaceState(null, "", "/loteos?key=clave-de-prueba");
    expect((await cargarConfiguracion()).googleMapsKey).toBe(import.meta.env.DEV ? "clave-de-prueba" : "");
  });

  it("ignora valores con tipo incorrecto", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: 123, whatsapp: null };
    expect(await cargarConfiguracion()).toEqual({
      googleMapsKey: "",
      whatsapp: "",
      email: "",
      telefono: "",
      direccion: "",
    });
  });
});

describe("mapa del loteo", () => {
  it("muestra la leyenda con los conteos y abre la ficha al elegir un lote", async () => {
    renderizar(<MapaLoteo propiedadId={1} />);
    const leyenda = await screen.findByRole("list", { name: "Lotes por estado" });
    expect(leyenda).toHaveTextContent("Disponible 17");
    expect(leyenda).toHaveTextContent("Reservado 3");
    expect(leyenda).toHaveTextContent("Vendido 4");

    fireEvent.click(screen.getByRole("button", { name: /^Lote M1-L05,/ }));
    const ficha = await screen.findByRole("complementary", { name: "Lote 5" });
    const whatsapp = within(ficha).getByRole("link", { name: "Consultar por WhatsApp" });
    expect(whatsapp.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/5490000000000\?text=/);
    expect(decodeURIComponent(whatsapp.getAttribute("href")!)).toContain("M1-L05");
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("elige el lote que nombra el asistente, solo si es de este loteo", async () => {
    renderizar(<MapaLoteo propiedadId={1} />);
    await screen.findByRole("list", { name: "Lotes por estado" });
    act(() => avisarLotes([{ propiedad_id: 2, lote_id: "M1-L05" }]));
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    act(() =>
      avisarLotes([
        { propiedad_id: 1, lote_id: "NO-EXISTE" },
        { propiedad_id: 1, lote_id: "M1-L07" },
      ]),
    );
    expect(await screen.findByRole("complementary", { name: "Lote 7" })).toBeInTheDocument();
    expect(Mapa3D.crear).not.toHaveBeenCalled();
  });

  it("elige lotes con teclado y filtra la tabla por estado", async () => {
    renderizar(<MapaLoteo propiedadId={1} />);
    const lote = await screen.findByRole("button", { name: /^Lote M2-L03,/ });
    fireEvent.keyDown(lote, { key: "Enter" });
    expect(lote).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Vendidos (4)" }));
    const tabla = screen.getByRole("table", { name: "Lotes del loteo" });
    expect(within(tabla).getAllByRole("row")).toHaveLength(1 + 4);
  });

  it("sin clave de Google no ofrece el 3D ni descarga Cesium", async () => {
    renderizar(<MapaLoteo propiedadId={1} />);
    await screen.findByRole("list", { name: "Lotes por estado" });
    await act(() => cargarConfiguracion());
    expect(screen.queryByRole("group", { name: "Vista del loteo" })).not.toBeInTheDocument();
    expect(Mapa3D.crear).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="cesium"]')).toBeNull();
  });

  it("con clave arranca en 3D, pasa al plano sin volver a crear el mapa", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: "clave-de-prueba", whatsapp: "" };
    const mapa = {
      prepararInicio: vi.fn().mockResolvedValue(undefined),
      animacionInicial: vi.fn(),
      elegir: vi.fn(),
      redibujar: vi.fn(),
      destruir: vi.fn(),
      salirDeVistaDesdeLote: vi.fn(),
    };
    vi.mocked(Mapa3D.crear).mockResolvedValue(mapa as unknown as Mapa3D);
    renderizar(<MapaLoteo propiedadId={1} />);
    await waitFor(() => expect(Mapa3D.crear).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mapa.animacionInicial).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "3D" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Loteo de ejemplo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Plano" }));
    expect(screen.getByRole("group", { name: /Plano del loteo/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "3D" }));
    expect(screen.queryByRole("group", { name: /Plano del loteo/ })).not.toBeInTheDocument();
    expect(Mapa3D.crear).toHaveBeenCalledTimes(1);
  });

  it("si el 3D falla, muestra el plano y avisa", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: "clave-de-prueba", whatsapp: "" };
    vi.mocked(Mapa3D.crear).mockRejectedValue(new Error("403"));
    renderizar(<MapaLoteo propiedadId={1} />);
    await waitFor(() => expect(Mapa3D.crear).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/El mapa 3D no está disponible/)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /Plano del loteo/ })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Vista del loteo" })).not.toBeInTheDocument();
  });

  it("ve el loteo desde un lote elegido y vuelve con Escape", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: "clave-de-prueba", whatsapp: "" };
    const mapa = {
      prepararInicio: vi.fn().mockResolvedValue(undefined),
      animacionInicial: vi.fn(),
      elegir: vi.fn(),
      volarALote: vi.fn(),
      redibujar: vi.fn(),
      destruir: vi.fn(),
      vistaDesdeLote: vi.fn(),
      salirDeVistaDesdeLote: vi.fn(),
    };
    vi.mocked(Mapa3D.crear).mockResolvedValue(mapa as unknown as Mapa3D);
    renderizar(<MapaLoteo propiedadId={1} />);
    await waitFor(() => expect(mapa.animacionInicial).toHaveBeenCalled());
    const eventos = vi.mocked(Mapa3D.crear).mock.calls[0]![1].eventos;
    act(() => eventos.alElegir("M1-L05"));

    fireEvent.click(await screen.findByRole("button", { name: "Ver desde el lote" }));
    expect(await screen.findByText(/Vista desde el lote/)).toBeInTheDocument();
    expect(mapa.vistaDesdeLote).toHaveBeenCalledWith("M1-L05");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(mapa.salirDeVistaDesdeLote).toHaveBeenCalledWith("M1-L05"));
    expect(screen.getByRole("complementary", { name: "Lote 5" })).toBeInTheDocument();
  });

  it("en el plano no ofrece la vista desde el lote", async () => {
    renderizar(<MapaLoteo propiedadId={1} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Lote M1-L05,/ }));
    await screen.findByRole("complementary", { name: "Lote 5" });
    expect(screen.queryByRole("button", { name: "Ver desde el lote" })).not.toBeInTheDocument();
  });

  it("abre las fotos 360, pasa a la siguiente y cierra con Escape sin cerrar la ficha", async () => {
    visor360.setPanorama.mockResolvedValue(true);
    renderizar(<MapaLoteo propiedadId={2} />);
    fireEvent.click(await screen.findByRole("button", { name: /^Lote M1-L05,/ }));
    fireEvent.click(screen.getByRole("button", { name: "Fotos 360°" }));
    const dialogo = await screen.findByRole("dialog", { name: "Entrada al loteo" });
    await waitFor(() => expect(visor360.setPanorama).toHaveBeenCalledWith("/panoramas/entrada.jpg"));
    expect(within(dialogo).getByText("Foto 360° · 1 de 2")).toBeInTheDocument();

    fireEvent.click(within(dialogo).getByRole("button", { name: "Foto 360 siguiente" }));
    await waitFor(() => expect(visor360.setPanorama).toHaveBeenLastCalledWith("/panoramas/plaza.jpg"));
    expect(screen.getByRole("dialog", { name: "Plaza central" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(visor360.destroy).toHaveBeenCalled();
    expect(screen.getByRole("complementary", { name: "Lote 5" })).toBeInTheDocument();
  });

  it("avisa si la foto 360 no carga", async () => {
    visor360.setPanorama.mockRejectedValue(new Error("404"));
    renderizar(<MapaLoteo propiedadId={2} />);
    fireEvent.click(await screen.findByRole("button", { name: "Fotos 360°" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar esta foto 360");
  });
});

describe("video de entrada", () => {
  it("video y después el mapa: el 3D se prepara por detrás y arranca al saltar el video", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: "clave-de-prueba", whatsapp: "" };
    const mapa = mapaSimulado();
    vi.mocked(Mapa3D.crear).mockResolvedValue(mapa as unknown as Mapa3D);
    renderizar(<MapaLoteo propiedadId={3} />);
    const video = await screen.findByLabelText("Video de presentación del loteo");
    expect(video).toHaveAttribute("src", VIDEO);
    expect((video as HTMLVideoElement).muted).toBe(true);
    await waitFor(() => expect(mapa.prepararInicio).toHaveBeenCalledTimes(1));
    expect(mapa.animacionInicial).not.toHaveBeenCalled();
    expect(screen.queryByRole("list", { name: "Lotes por estado" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Saltar video" }));
    await waitFor(() => expect(mapa.animacionInicial).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByLabelText("Video de presentación del loteo")).toBeNull());
    expect(screen.getByRole("list", { name: "Lotes por estado" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3D" })).toHaveAttribute("aria-pressed", "true");
    expect(Mapa3D.crear).toHaveBeenCalledTimes(1);
  });

  it("al terminar el video pasa solo al mapa; sin clave, al plano", async () => {
    renderizar(<MapaLoteo propiedadId={3} />);
    const video = await screen.findByLabelText("Video de presentación del loteo");
    fireEvent.ended(video);
    await waitFor(() => expect(screen.queryByLabelText("Video de presentación del loteo")).toBeNull());
    expect(screen.getByRole("group", { name: /Plano del loteo/ })).toBeInTheDocument();
    expect(Mapa3D.crear).not.toHaveBeenCalled();
  });

  it("solo el video: no crea el 3D hasta que la persona lo pide", async () => {
    window.ASOCIADOS_CONFIG = { googleMapsKey: "clave-de-prueba", whatsapp: "" };
    const mapa = mapaSimulado();
    vi.mocked(Mapa3D.crear).mockResolvedValue(mapa as unknown as Mapa3D);
    renderizar(<MapaLoteo propiedadId={4} />);
    await screen.findByLabelText("Video de presentación del loteo");
    await act(() => cargarConfiguracion());
    expect(screen.getByRole("button", { name: "Video" })).toHaveAttribute("aria-pressed", "true");
    expect(Mapa3D.crear).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Ver el plano" }));
    expect(screen.getByRole("group", { name: /Plano del loteo/ })).toBeInTheDocument();
    expect(Mapa3D.crear).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Video" }));
    fireEvent.click(await screen.findByRole("button", { name: "Explorar el loteo en 3D" }));
    await waitFor(() => expect(mapa.animacionInicial).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Video de presentación del loteo")).toBeNull();
    expect(Mapa3D.crear).toHaveBeenCalledTimes(1);
  });

  it("con movimiento reducido no reproduce solo: va directo al mapa", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduced-motion"), media: q }));
    renderizar(<MapaLoteo propiedadId={3} />);
    await screen.findByRole("list", { name: "Lotes por estado" });
    expect(screen.queryByRole("button", { name: "Saltar video" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Video" }));
    const video = screen.getByLabelText("Video de presentación del loteo") as HTMLVideoElement;
    expect(video.autoplay).toBe(false);
    expect(video.controls).toBe(true);
  });
});
