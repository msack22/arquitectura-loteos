import { CABECERA_CSRF, type PortalCliente } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PortalDelProyecto } from "../panel/portal/PortalDelProyecto";
import { renderizar } from "../pruebas/renderizar";
import Portal from "./Portal";

const TOKEN = "T".repeat(43);
const FOTO = "2b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.jpg";
const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};

const PORTAL: PortalCliente = {
  proyecto: {
    nombre: "Casa de prueba",
    cliente: "Cliente de prueba",
    ubicacion: "Calle Falsa 123, Gualeguaychú",
    tipo_obra: "vivienda",
    estado: "activo",
    etapa_actual: "direccion_obra",
  },
  etapas: [
    {
      clave: "croquis",
      estado: "terminada",
      inicio_el: "2026-10-01",
      fin_previsto_el: null,
      fin_el: "2026-10-20",
    },
    {
      clave: "direccion_obra",
      estado: "en_curso",
      inicio_el: "2026-11-01",
      fin_previsto_el: "2027-03-01",
      fin_el: null,
    },
  ],
  certificados: [
    {
      presupuesto: "Obra",
      numero: 2,
      fecha: "2026-12-14",
      estado: "emitido",
      moneda: "ARS",
      monto: 500000,
      avance_pct: 42.5,
    },
    {
      presupuesto: "Obra",
      numero: 1,
      fecha: "2026-12-06",
      estado: "cobrado",
      moneda: "ARS",
      monto: 300000,
      avance_pct: 20,
    },
  ],
  pagos: [{ fecha: "2026-12-10", etapa: "croquis", monto: 1000, moneda: "USD" }],
  totales: { honorarios: { USD: 1200 }, cobrado: { USD: 1000 }, saldo: { USD: 200 } },
  visitas: [
    {
      id: 3,
      fecha: "2026-12-15",
      observaciones: "Platea hormigonada.",
      fotos: [{ archivo: FOTO, nota: "Platea" }],
    },
  ],
  actualizado_el: "2026-12-16T15:00:00.000Z",
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("portal del cliente", () => {
  it("muestra etapas, avance, visitas con fotos por el token y pagos", async () => {
    const api = vi.fn(async (url: string) =>
      url === `/api/portal/${TOKEN}` ? json(PORTAL) : json({ error: "no_encontrado", mensaje: "No." }, 404),
    );
    vi.stubGlobal("fetch", api);
    renderizar(<Portal />, { ruta: `/portal/${TOKEN}`, patron: "/portal/:token" });

    expect(await screen.findByRole("heading", { name: "Casa de prueba", level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Etapa actual: Dirección de obra/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Avance de obra" })).toHaveAttribute("value", "42.5");
    expect(screen.getByRole("img", { name: "Platea" })).toHaveAttribute(
      "src",
      `/api/portal/${TOKEN}/fotos/${FOTO}`,
    );
    const pagos = screen.getByRole("region", { name: "Pagos de honorarios" });
    expect(within(pagos).getByText("US$ 200")).toBeInTheDocument();
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
    expect(document.querySelector('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
  });

  it("con un enlace revocado avisa sin mostrar nada; con uno mal copiado ni pregunta", async () => {
    const api = vi.fn(async () => json({ error: "no_encontrado", mensaje: "No existe." }, 404));
    vi.stubGlobal("fetch", api);
    const { unmount } = renderizar(<Portal />, { ruta: `/portal/${TOKEN}`, patron: "/portal/:token" });
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos abrir este enlace");
    unmount();

    api.mockClear();
    renderizar(<Portal />, { ruta: "/portal/corto", patron: "/portal/:token" });
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos abrir este enlace");
    expect(api).not.toHaveBeenCalled();
  });
});

describe("portal del cliente en el panel", () => {
  it("genera el enlace, lo muestra una vez con el token CSRF y permite desactivarlo", async () => {
    let activo = false;
    const api = vi.fn(async (url: string, init?: RequestInit) => {
      const ruta = `${init?.method ?? "GET"} ${url}`;
      const estado = activo
        ? { activo: true, creado_el: "2026-12-16T15:00:00.000Z", creado_por: "Persona" }
        : { activo: false, creado_el: null, creado_por: null };
      if (ruta === "GET /api/auth/sesion") return json(SESION);
      if (ruta === "GET /api/panel/proyectos/7/portal") return json(estado);
      if (ruta === "POST /api/panel/proyectos/7/portal") {
        activo = true;
        return json(
          { activo: true, creado_el: "2026-12-16T15:00:00.000Z", creado_por: "Persona", token: TOKEN },
          201,
        );
      }
      if (ruta === "DELETE /api/panel/proyectos/7/portal") {
        activo = false;
        return new Response(null, { status: 204 });
      }
      return json({ error: "no_encontrado", mensaje: "No." }, 404);
    });
    vi.stubGlobal("fetch", api);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderizar(<PortalDelProyecto proyectoId={7} />);

    expect(await screen.findByText("Todavía no tiene enlace.")).toBeInTheDocument();
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/auth/sesion", expect.anything()));
    fireEvent.click(screen.getByRole("button", { name: "Generar enlace" }));
    const enlace = await screen.findByRole("textbox", { name: "Enlace para el cliente" });
    expect(enlace).toHaveValue(`${window.location.origin}/portal/${TOKEN}`);
    const post = api.mock.calls.find(
      ([u, i]) => u === "/api/panel/proyectos/7/portal" && i?.method === "POST",
    );
    expect((post![1]!.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
    expect(
      await screen.findByText(/Enlace activo, generado el 16\/12\/2026 por Persona/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }));
    expect(await screen.findByText("Todavía no tiene enlace.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Enlace para el cliente" })).not.toBeInTheDocument();
  });
});
