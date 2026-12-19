import { CABECERA_CSRF, type Asiento, type Pendiente, type Visita } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";
import { LibroDeObra, PendientesDelProyecto, VisitasDelProyecto } from "./seguimiento/SeguimientoDelProyecto";

const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};
const FOTO = "2b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.jpg";

const VISITA: Visita = {
  id: 3,
  proyecto_id: 7,
  revision: 1,
  fecha: "2026-12-15",
  observaciones: "Platea hormigonada.",
  ubicacion: null,
  fotos: [{ archivo: FOTO, nota: "Platea" }],
  visible_cliente: false,
  cargada_por: "Persona",
  cargada_el: "2026-12-15T12:00:00.000Z",
};

const PENDIENTE: Pendiente = {
  id: 9,
  proyecto_id: 7,
  revision: 2,
  texto: "Pedir medidor",
  responsable: "Cliente",
  vence_el: "2026-12-01",
  atrasado: true,
  hecho: null,
  creado_por: "Persona",
  creado_el: "2026-11-20T12:00:00.000Z",
};

const ASIENTO: Asiento = {
  id: 4,
  proyecto_id: 7,
  tipo: "orden_servicio",
  numero: 1,
  fecha: "2026-12-10",
  asunto: "Replanteo",
  texto: "Replantear el eje 3.",
  emitido_por: "Persona",
  emitido_el: "2026-12-10T12:00:00.000Z",
  anulacion: null,
};

function simularApi() {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    const cuerpo = () => JSON.parse(String(init!.body)) as Record<string, unknown>;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "POST /api/panel/archivos/obra") return json({ archivo: FOTO, url: `/x/${FOTO}` }, 201);
    if (ruta === "POST /api/panel/proyectos/7/visitas") return json({ ...VISITA, ...cuerpo(), id: 10 }, 201);
    if (ruta === "GET /api/panel/proyectos/7/visitas") return json([VISITA]);
    if (ruta === "GET /api/panel/proyectos/7/pendientes") return json([PENDIENTE]);
    if (ruta === "POST /api/panel/pendientes/9/hecho")
      return json({
        ...PENDIENTE,
        revision: 3,
        atrasado: false,
        hecho: { el: "2026-12-16", por: "Persona" },
      });
    if (ruta === "POST /api/panel/proyectos/7/pendientes")
      return json({ ...PENDIENTE, ...cuerpo(), id: 11, revision: 1, atrasado: false }, 201);
    if (ruta === "GET /api/panel/proyectos/7/libro-de-obra") return json([ASIENTO]);
    if (ruta === "POST /api/panel/proyectos/7/libro-de-obra")
      return json({ ...ASIENTO, ...cuerpo(), id: 5, numero: 2 }, 201);
    if (ruta === "POST /api/panel/asientos/4/anular")
      return json({ ...ASIENTO, anulacion: { por: "Persona", el: "2026-12-16T12:00:00.000Z", ...cuerpo() } });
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
  return JSON.parse(String(llamada![1]!.body)) as Record<string, unknown>;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("visita de obra desde el celular", () => {
  it("sube fotos, toma la ubicación y guarda la visita", async () => {
    const api = simularApi();
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: -33.01312345, longitude: -58.5727, accuracy: 9.4 },
          } as GeolocationPosition),
      },
    });
    renderizar(<RutasPanel />, { ruta: "/panel/proyectos/7/visitas/nueva", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Nueva visita de obra" })).toBeInTheDocument();

    const archivo = new File(["foto"], "obra.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText(/Sacar o elegir fotos/), { target: { files: [archivo] } });
    const fotos = await screen.findByRole("list", { name: "Fotos de la visita" });
    fireEvent.change(within(fotos).getByLabelText("Nota de la foto 1"), { target: { value: "Encadenado" } });

    fireEvent.click(screen.getByRole("button", { name: "Usar mi ubicación" }));
    expect(await screen.findByText(/precisión de 9 m/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Observaciones"), { target: { value: "Encadenado terminado." } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Mostrar en el portal del cliente" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar visita" }));

    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/proyectos/7/visitas")).toMatchObject({
        observaciones: "Encadenado terminado.",
        ubicacion: { lat: -33.013123, lon: -58.5727, precision_m: 9 },
        fotos: [{ archivo: FOTO, nota: "Encadenado" }],
        visible_cliente: false,
      }),
    );
  });

  it("no guarda sin observaciones", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/proyectos/7/visitas/nueva", patron: "/panel/*" });
    fireEvent.click(await screen.findByRole("button", { name: "Guardar visita" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escribí qué se vio en la visita.");
    expect(api.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);
  });

  it("lista las visitas con sus fotos privadas y si son solo para el estudio", async () => {
    simularApi();
    renderizar(<VisitasDelProyecto proyectoId={7} />);
    expect(await screen.findByText("Platea hormigonada.")).toBeInTheDocument();
    expect(screen.getByText(/1 foto · solo para el estudio/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Platea" })).toHaveAttribute(
      "src",
      `/api/panel/archivos/obra/${FOTO}`,
    );
    expect(screen.getByRole("link", { name: "Cargar visita" })).toHaveAttribute(
      "href",
      "/panel/proyectos/7/visitas/nueva",
    );
  });
});

describe("pendientes y libro de obra", () => {
  it("tilda un pendiente con la revisión leída y agrega otro", async () => {
    const api = simularApi();
    renderizar(<PendientesDelProyecto proyectoId={7} />);
    expect(await screen.findByText("Atrasado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Pedir medidor" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/pendientes/9/hecho")).toEqual({ revision: 2, hecho: true }),
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Nuevo pendiente" }), {
      target: { value: "Elegir cerámicos" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Agregar pendiente" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/proyectos/7/pendientes")).toEqual({
        texto: "Elegir cerámicos",
        responsable: null,
        vence_el: null,
      }),
    );
  });

  it("emite una nota de pedido, anula una orden y ofrece el PDF", async () => {
    const api = simularApi();
    renderizar(<LibroDeObra proyectoId={7} />);
    expect(await screen.findByText("OS 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Descargar PDF" })).toHaveAttribute(
      "href",
      "/api/panel/proyectos/7/libro-de-obra/pdf",
    );

    const form = screen.getByRole("form", { name: "Nuevo asiento" });
    fireEvent.change(within(form).getByLabelText("Tipo"), { target: { value: "nota_pedido" } });
    fireEvent.change(within(form).getByLabelText("Asunto"), { target: { value: "Detalle de escalera" } });
    fireEvent.change(within(form).getByLabelText("Contenido"), { target: { value: "Se pide el detalle." } });
    fireEvent.click(within(form).getByRole("button", { name: "Emitir nota de pedido" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/proyectos/7/libro-de-obra")).toMatchObject({
        tipo: "nota_pedido",
        asunto: "Detalle de escalera",
      }),
    );
    expect(await screen.findByText("Se emitió la NP 2.")).toBeInTheDocument();

    vi.spyOn(window, "prompt").mockReturnValue("Duplicada");
    fireEvent.click(screen.getByText("OS 1"));
    fireEvent.click(screen.getByRole("button", { name: "Anular" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/asientos/4/anular")).toEqual({ motivo: "Duplicada" }),
    );
  });
});
