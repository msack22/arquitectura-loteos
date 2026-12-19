import { LoteoGeoJSONSchema } from "@asociados/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../../pruebas/renderizar";
import { MapaLoteo } from "./componentes/MapaLoteo";
import { cargarConfiguracion, reiniciarConfiguracion } from "../../datos/configuracion";
import { proyectarAPlano } from "./geometria";
import { Mapa3D } from "./mapa3d/Mapa3D";

vi.mock("./mapa3d/Mapa3D", () => ({ Mapa3D: { crear: vi.fn() } }));

const geojson = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/pruebas/lotes-ejemplo.geojson"), "utf8"), // vitest corre desde apps/web
) as unknown;
const loteo = LoteoGeoJSONSchema.parse(geojson);

function simularServidor() {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        url === "/api/loteos/1"
          ? new Response(JSON.stringify(geojson), { headers: { "content-type": "application/json" } })
          : new Response("", { status: 404 }), // sin config.js
      ),
    ),
  );
}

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
    const mapa = { animacionInicial: vi.fn(), elegir: vi.fn(), redibujar: vi.fn(), destruir: vi.fn() };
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
});
