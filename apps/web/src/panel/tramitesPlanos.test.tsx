import { CABECERA_CSRF, type Plano, type Tramite, type TramiteResumen } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";

// pdf.js no corre en jsdom: el visor se reemplaza por algo que muestra qué PDF abriría.
vi.mock("../componentes/VisorPdf", () => ({
  VisorPdf: ({ url, titulo }: { url: string; titulo: string }) => (
    <div role="region" aria-label={titulo} data-url={url} />
  ),
}));

const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};
const PDF1 = "0b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.pdf";
const PDF2 = "1b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.pdf";

const resumen = (cambios: Partial<TramiteResumen>): TramiteResumen => ({
  id: 4,
  proyecto: { id: 7, nombre: "Vivienda de prueba" },
  municipio: "Gualeguaychú",
  nombre: "Permiso de obra",
  ente: "Obras Privadas",
  estado: "presentado",
  expediente: "EXP-1",
  vence_el: "2026-12-20",
  aviso: "por_vencer",
  requisitos_listos: 1,
  requisitos_total: 2,
  ...cambios,
});

const TRAMITE: Tramite = {
  ...resumen({}),
  plantilla_id: 3,
  descripcion: null,
  vigencia_dias: null,
  presentado_el: "2026-12-10",
  resuelto_el: null,
  tasa: null,
  tasa_pagada_el: null,
  requisitos: [
    { texto: "Planos visados", listo: true },
    { texto: "Planilla de locales", listo: false },
  ],
  documentos: [],
  nota: null,
  historial: [{ estado: "presentado", fecha: "2026-12-10", por: "Persona", nota: null }],
  revision: 3,
  creado_por: "Persona",
  creado_el: "2026-12-01T12:00:00.000Z",
};

const version = (numero: number, archivo: string, estado: Plano["versiones"][number]["estado"]) => ({
  numero,
  archivo,
  estado,
  nota: null,
  subida_por: "Persona",
  subida_el: "2026-12-05T12:00:00.000Z",
  estado_el: estado === "borrador" ? null : "2026-12-06",
  estado_por: estado === "borrador" ? null : "Persona",
});

const PLANO: Plano = {
  id: 5,
  proyecto: { id: 7, nombre: "Vivienda de prueba" },
  nombre: "Plano municipal",
  categoria: "municipal",
  revision: 4,
  versiones: [version(2, PDF2, "borrador"), version(1, PDF1, "visado")],
};

function simularApi(plantillas: unknown[] = []) {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "GET /api/panel/vencimientos")
      return json([
        resumen({
          id: 8,
          nombre: "Liquidación de derechos",
          estado: "pendiente",
          aviso: "vencido",
          vence_el: "2026-12-14",
        }),
        resumen({}),
      ]);
    if (ruta === "GET /api/panel/tramites/4") return json(TRAMITE);
    if (ruta === "POST /api/panel/tramites/4/estado") {
      const cambio = JSON.parse(String(init!.body));
      return json({ ...TRAMITE, estado: cambio.estado, revision: 4 });
    }
    if (ruta === "PUT /api/panel/tramites/4")
      return json({ ...TRAMITE, ...JSON.parse(String(init!.body)), revision: 4 });
    if (ruta === "GET /api/panel/plantillas-tramite") return json(plantillas);
    if (ruta === "POST /api/panel/plantillas-tramite/iniciales") return json([], 201);
    if (ruta === "GET /api/panel/planos/5") return json(PLANO);
    if (ruta === "POST /api/panel/planos/5/versiones/2/estado") {
      return json({ ...PLANO, revision: 5, versiones: [version(2, PDF2, "visado"), PLANO.versiones[1]] });
    }
    return json({ error: "no_encontrado", mensaje: "No existe." }, 404);
  });
  vi.stubGlobal("fetch", api);
  return api;
}

const cuerpoDe = (api: ReturnType<typeof simularApi>, ruta: string) => {
  const [metodo, url] = ruta.split(" ");
  const llamada = api.mock.calls.find(([u, i]) => u === url && i?.method === metodo);
  expect(llamada).toBeDefined();
  expect((llamada![1]!.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
  return JSON.parse(String(llamada![1]!.body));
};

afterEach(() => vi.unstubAllGlobals());

describe("trámites en el panel", () => {
  it("lista los vencimientos con texto (no solo color) y los cuenta en el menú", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/tramites", patron: "/panel/*" });
    const tabla = await screen.findByRole("region", { name: "Trámites por vencer" });
    expect(within(tabla).getByText("Venció el 14/12/2026")).toBeInTheDocument();
    expect(within(tabla).getByText("Vence el 20/12/2026")).toBeInTheDocument();
    expect(within(tabla).getByRole("link", { name: "Permiso de obra" })).toHaveAttribute(
      "href",
      "/panel/tramites/4",
    );
    const menu = screen.getByRole("navigation", { name: "Panel" });
    expect(within(menu).getByRole("link", { name: /Trámites/ })).toHaveTextContent("2 pendientes");
  });

  it("cambia el estado y guarda los requisitos con la revisión leída", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/tramites/4", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: /Permiso de obra/ })).toBeInTheDocument();
    expect(screen.getByText(/Vence el 20\/12\/2026\. Faltan pocos días/)).toBeInTheDocument();

    const estado = screen.getByRole("form", { name: "Cambio de estado" });
    fireEvent.change(within(estado).getByLabelText("Pasar a"), { target: { value: "observado" } });
    fireEvent.change(within(estado).getByLabelText("Nota (opcional)"), { target: { value: "Falta firma" } });
    fireEvent.click(within(estado).getByRole("button", { name: "Guardar el estado" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/tramites/4/estado")).toMatchObject({
        revision: 3,
        estado: "observado",
        nota: "Falta firma",
      }),
    );

    const datos = await screen.findByRole("form", { name: "Datos del trámite" });
    fireEvent.click(within(datos).getByLabelText("Planilla de locales"));
    fireEvent.click(within(datos).getByRole("button", { name: "Guardar los datos" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "PUT /api/panel/tramites/4").requisitos).toEqual([
        { texto: "Planos visados", listo: true },
        { texto: "Planilla de locales", listo: true },
      ]),
    );
  });

  it("sin plantillas ofrece cargar las de Gualeguaychú", async () => {
    const api = simularApi([]);
    renderizar(<RutasPanel />, { ruta: "/panel/tramites/plantillas", patron: "/panel/*" });
    fireEvent.click(await screen.findByRole("button", { name: "Cargar las de Gualeguaychú" }));
    await waitFor(() => exigirPedidoConCsrf(api, "POST /api/panel/plantillas-tramite/iniciales"));
  });
});

describe("planos en el panel", () => {
  it("abre la última versión en el visor, cambia de versión y marca visado", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/planos/5", patron: "/panel/*" });
    const visor = await screen.findByRole("region", { name: "Plano municipal, versión 2" });
    expect(visor).toHaveAttribute("data-url", `/api/panel/archivos/obra/${PDF2}`);

    const versiones = screen.getByRole("region", { name: "Versiones del plano" });
    // Conforme a obra solo se ofrece en la última; la v1 (vieja) no lo tiene.
    const v1 = within(versiones).getByText("v1").closest("tr")!;
    expect(within(v1).queryByRole("button", { name: "Conforme a obra" })).toBeNull();
    fireEvent.click(within(v1).getByRole("button", { name: "Ver" }));
    expect(await screen.findByRole("region", { name: "Plano municipal, versión 1" })).toHaveAttribute(
      "data-url",
      `/api/panel/archivos/obra/${PDF1}`,
    );

    const v2 = within(versiones).getByText("v2").closest("tr")!;
    fireEvent.click(within(v2).getByRole("button", { name: "Marcar visado" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/planos/5/versiones/2/estado")).toMatchObject({
        revision: 4,
        estado: "visado",
      }),
    );
  });
});

/** Para pedidos sin cuerpo: solo comprueba que se hicieron con el token CSRF. */
function exigirPedidoConCsrf(api: ReturnType<typeof simularApi>, ruta: string) {
  const [metodo, url] = ruta.split(" ");
  const llamada = api.mock.calls.find(([u, i]) => u === url && i?.method === metodo);
  expect(llamada).toBeDefined();
  expect((llamada![1]!.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
}
