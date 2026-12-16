import { CABECERA_CSRF, ETAPAS, type ProyectoDetalle } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";

const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};

const etapa = (clave: (typeof ETAPAS)[number]) => ({
  clave,
  estado: "pendiente" as const,
  inicio_el: null,
  fin_previsto_el: null,
  fin_el: null,
  honorario: null,
  honorario_calculado: null,
  cobrado: 0,
  saldo: null,
  atrasada: false,
});

const PROYECTO: ProyectoDetalle = {
  id: 7,
  version: 3,
  nombre: "Vivienda de prueba",
  cliente: { id: 1, nombre: "Cliente de prueba" },
  ubicacion: { tipo: "lote", propiedad_id: 1, lote_id: "M1-L05" },
  tipo_obra: "vivienda",
  estado: "activo",
  etapa_actual: "croquis",
  creado_el: "2026-11-01T12:00:00.000Z",
  superficie_m2: 140,
  honorario_total: { monto: 12000, moneda: "USD" },
  notas: null,
  etapas: ETAPAS.map((c) =>
    c === "croquis"
      ? {
          ...etapa(c),
          estado: "en_curso" as const,
          inicio_el: "2026-11-02",
          fin_previsto_el: "2026-12-01",
          honorario: { tipo: "porcentaje" as const, porcentaje: 10 },
          honorario_calculado: { monto: 1200, moneda: "USD" as const },
          cobrado: 500,
          saldo: 700,
          atrasada: true,
        }
      : etapa(c),
  ),
  cobros: [
    {
      id: 1,
      etapa: "croquis",
      fecha: "2026-11-10",
      monto: 500,
      moneda: "USD",
      medio: "transferencia",
      nota: null,
      registrado_por: "Persona de arquitectura",
    },
  ],
  hitos: [],
  totales: { honorarios: { USD: 1200 }, cobrado: { USD: 500 }, saldo: { USD: 700 } },
};

const LINEA = [
  { fecha: "2026-11-01", tipo: "proyecto_creado", titulo: "Proyecto cargado en el panel", futuro: false },
  { fecha: "2026-11-10", tipo: "cobro", titulo: "Cobro de honorarios: US$ 500", futuro: false },
  {
    fecha: "2026-12-01",
    tipo: "etapa_prevista",
    titulo: "Atrasada: Croquis preliminar",
    futuro: false,
    atrasado: true,
  },
  { fecha: "2099-01-10", tipo: "hito", titulo: "Presentación al cliente", futuro: true, hito_id: 4 },
].map((e) => ({ detalle: null, atrasado: false, hito_id: null, ...e }));

function simularApi() {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const propiedades = readFileSync(resolve(process.cwd(), "src/pruebas/propiedades-ejemplo.json"), "utf8");
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "GET /api/propiedades") return new Response(propiedades);
    if (ruta === "GET /api/panel/proyectos")
      return json(
        [PROYECTO].map(
          ({ id, version, nombre, cliente, ubicacion, tipo_obra, estado, etapa_actual, creado_el }) => ({
            id,
            version,
            nombre,
            cliente,
            ubicacion,
            tipo_obra,
            estado,
            etapa_actual,
            creado_el,
          }),
        ),
      );
    if (ruta === "GET /api/panel/proyectos/7") return json(PROYECTO);
    if (ruta === "GET /api/panel/proyectos/7/linea-de-tiempo") return json(LINEA);
    if (ruta === "POST /api/panel/proyectos/7/cobros") return json({ ...PROYECTO, version: 4 });
    return json({ error: "no_encontrado", mensaje: "No existe." }, 404);
  });
  vi.stubGlobal("fetch", api);
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("proyectos en el panel", () => {
  it("arquitectura entra a proyectos y no ve la parte inmobiliaria", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Proyectos" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Panel" });
    expect(within(nav).getByRole("link", { name: "Contactos" })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: "Propiedades" })).toBeNull();
    expect(await screen.findByRole("link", { name: "Vivienda de prueba" })).toBeInTheDocument();
  });

  it("muestra etapas, saldo y la línea de tiempo con la marca de hoy", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/proyectos/7", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Vivienda de prueba" })).toBeInTheDocument();
    const croquis = screen.getByRole("group", { name: "Croquis preliminar" });
    expect(within(croquis).getByText("Atrasada")).toBeInTheDocument();
    expect(within(croquis).getByText(/cobrado US\$ 500 · saldo US\$ 700/)).toBeInTheDocument();
    const linea = await screen.findByRole("list", { name: "Eventos del proyecto" });
    const items = within(linea)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items[0]).toContain("Presentación al cliente");
    expect(items[1]).toBe("Hoy");
    expect(items.at(-1)).toContain("Proyecto cargado en el panel");
    expect(
      within(linea).getByRole("button", { name: "Borrar el hito Presentación al cliente" }),
    ).toBeInTheDocument();
  });

  it("registra un cobro con la versión leída y el token CSRF", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/proyectos/7", patron: "/panel/*" });
    const form = await screen.findByRole("form", { name: "Registrar cobro" });
    fireEvent.change(within(form).getByLabelText("Monto (USD)"), { target: { value: "700" } });
    fireEvent.click(within(form).getByRole("button", { name: "Registrar cobro" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/api/panel/proyectos/7/cobros",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const pedido = api.mock.calls.find(
      ([url, init]) => url.endsWith("/cobros") && init?.method === "POST",
    )![1]!;
    expect((pedido.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
    expect(JSON.parse(String(pedido.body))).toMatchObject({
      version: 3,
      etapa: "croquis",
      monto: 700,
      moneda: "USD",
      medio: "transferencia",
    });
    expect(await within(form).findByText("Cobro registrado.")).toBeInTheDocument();
  });
});
