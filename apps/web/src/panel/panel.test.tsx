import { CABECERA_CSRF } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import { aBorrador, aEntrada, numero } from "./formularioPropiedad";
import { destinoSeguro } from "./RequiereSesion";
import RutasPanel from "./RutasPanel";

const leer = (archivo: string) => readFileSync(resolve(process.cwd(), "src/pruebas", archivo), "utf8");
const SESION = { usuario: { id: 1, nombre: "Persona de ventas", rol: "ventas" }, csrf: "c".repeat(43) };

/** API simulada: responde según método y URL; guarda los pedidos para revisarlos. */
function simularApi(conSesion: boolean) {
  let sesion = conSesion;
  const loteo = JSON.parse(leer("lotes-ejemplo.geojson")) as {
    loteo: unknown;
    features: { properties: Record<string, unknown> }[];
  };
  const lotes = loteo.features.map(
    (f) => ({ ...f.properties, reserva_vence_el: null }) as Record<string, unknown>,
  );
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const fetchFalso = vi.fn(async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? "GET";
    const ruta = `${metodo} ${url}`;
    if (ruta === "GET /api/auth/sesion")
      return sesion ? json(SESION) : json({ error: "sin_sesion", mensaje: "x" }, 401);
    if (ruta === "POST /api/auth/ingresar") {
      sesion = true;
      return json(SESION);
    }
    if (ruta === "GET /api/propiedades") return new Response(leer("propiedades-ejemplo.json"));
    if (ruta === "GET /api/panel/loteos/1") return json({ propiedad_id: 1, loteo: loteo.loteo, lotes });
    if (metodo === "PATCH" && url.startsWith("/api/panel/loteos/1/lotes/")) {
      const id = decodeURIComponent(url.split("/").at(-1)!);
      return json({ ...lotes.find((l) => l.id === id), ...JSON.parse(String(init?.body)) });
    }
    return json({ error: "no_encontrado", mensaje: "No existe." }, 404);
  });
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

function Ubicacion() {
  const { pathname } = useLocation();
  return <output aria-label="URL">{pathname}</output>;
}
const panel = (ruta: string) =>
  renderizar(
    <>
      <RutasPanel />
      <Ubicacion />
    </>,
    { ruta, patron: "/panel/*" },
  );

afterEach(() => vi.unstubAllGlobals());

describe("ingreso al panel", () => {
  beforeEach(() => simularApi(false));

  it("sin sesión manda al ingreso y después vuelve a donde quería ir", async () => {
    panel("/panel/loteos");
    expect(await screen.findByRole("heading", { name: "Panel interno" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ventas@ejemplo.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "una-clave-de-prueba" } });
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    expect(await screen.findByRole("heading", { name: "Loteos y lotes" })).toBeInTheDocument();
    expect(screen.getByText("Persona de ventas")).toBeInTheDocument();
  });

  it("solo vuelve a rutas del panel (sin redirecciones a otros sitios)", () => {
    expect(destinoSeguro("/panel/consultas")).toBe("/panel/consultas");
    expect(destinoSeguro("https://otro.example")).toBe("/panel");
    expect(destinoSeguro("//otro.example/panel")).toBe("/panel");
    expect(destinoSeguro("/panel/ingresar")).toBe("/panel");
  });
});

describe("lotes en el panel", () => {
  it("al reservar propone un vencimiento y guarda con el token CSRF", async () => {
    const api = simularApi(true);
    panel("/panel/loteos/1");
    const estado = await screen.findByLabelText("Estado de Manzana 1, lote 1");
    fireEvent.change(estado, { target: { value: "reservado" } });
    expect(screen.getByLabelText("Reserva de Manzana 1, lote 1 vence el")).not.toHaveValue("");
    const fila = estado.closest("tr")!;
    fireEvent.click(within(fila).getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/api/panel/loteos/1/lotes/M1-L01",
        expect.objectContaining({ method: "PATCH" }),
      ),
    );
    const pedido = api.mock.calls.find(([, init]) => init?.method === "PATCH")![1]!;
    expect((pedido.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
    expect(JSON.parse(String(pedido.body))).toMatchObject({ estado: "reservado" });
  });
});

describe("formulario de propiedad", () => {
  it("convierte números con coma y avisa qué campo revisar", () => {
    const ok = aEntrada({
      ...aBorrador(),
      titulo: "Casa en el centro",
      monto: "95.000",
      sup_terreno: "300,5",
    });
    expect(ok.ok && ok.datos).toMatchObject({
      precio: { monto: 95000, moneda: "USD" },
      superficie_terreno_m2: 300.5,
    });
    expect([numero("1.234,5"), numero("1234.5"), numero("1.500"), numero("12.5"), numero("")]).toEqual([
      1234.5,
      1234.5,
      1500,
      12.5,
      undefined,
    ]);
    const conCoordenadas = aEntrada({
      ...aBorrador(),
      titulo: "Casa",
      monto: "1",
      lat: "-33.010",
      lon: "-58,52",
    });
    expect(conCoordenadas.ok && conCoordenadas.datos.ubicacion).toEqual({ lat: -33.01, lon: -58.52 });
    const mal = aEntrada({ ...aBorrador(), titulo: "x", monto: "", lat: "-33" });
    expect(mal.ok).toBe(false);
    expect(!mal.ok && Object.keys(mal.errores).sort()).toEqual(["lat", "monto", "titulo"]);
  });
});
