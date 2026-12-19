import { CABECERA_CSRF, type Alquileres, type DetalleContrato } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";

const SESION = {
  usuario: { id: 3, nombre: "Persona de ventas", rol: "ventas" },
  csrf: "c".repeat(43),
};
const WHATSAPP = "https://wa.me/00000000000?text=Hola";

const DATOS = {
  propiedad_id: null,
  inmueble: "Calle Falsa 123",
  locador: { nombre: "Locador", telefono: null, email: null },
  locatario: { nombre: "Inquilina", telefono: "000 0000-0000", email: null },
  garante: null,
  inicio_el: "2026-01-01",
  fin_el: "2027-12-31",
  moneda: "ARS" as const,
  monto_inicial: 100000,
  dia_de_pago: 10,
  regimen: "dnu_70_2023" as const,
  ajuste: { indice: "IPC" as const, frecuencia_meses: 6, atraso_meses: 2 },
  notas: null,
};

const DETALLE: DetalleContrato = {
  contrato: {
    id: 5,
    revision: 1,
    datos: DATOS,
    rescision: null,
    creado_por: "Persona",
    creado_el: "2025-12-20T12:00:00.000Z",
  },
  estado: "vigente",
  monto_actual: 112500,
  proximo_ajuste: {
    numero: 2,
    desde: "2027-01-01",
    hasta: "2027-06-30",
    monto: null,
    coeficiente: null,
    indices: null,
    falta: { serie: "IPC", periodo: "2026-11" },
  },
  tramos: [
    {
      numero: 0,
      desde: "2026-01-01",
      hasta: "2026-06-30",
      monto: 100000,
      coeficiente: null,
      indices: null,
      falta: null,
    },
    {
      numero: 1,
      desde: "2026-07-01",
      hasta: "2026-12-31",
      monto: 112500,
      coeficiente: 1.125,
      indices: { desde: { periodo: "2025-11", valor: 100 }, hasta: { periodo: "2026-05", valor: 112.5 } },
      falta: null,
    },
    {
      numero: 2,
      desde: "2027-01-01",
      hasta: "2027-06-30",
      monto: null,
      coeficiente: null,
      indices: null,
      falta: { serie: "IPC", periodo: "2026-11" },
    },
  ],
  meses: [
    {
      periodo: "2026-01",
      vence_el: "2026-01-10",
      monto: 100000,
      estado: "cobrado",
      cobro: {
        id: 40,
        contrato_id: 5,
        periodo: "2026-01",
        fecha: "2026-01-08",
        monto: 100000,
        medio: "efectivo",
        nota: null,
        registrado_por: "Persona",
        registrado_el: "2026-01-08T12:00:00.000Z",
      },
    },
    { periodo: "2026-02", vence_el: "2026-02-10", monto: 100000, estado: "atrasado", cobro: null },
    { periodo: "2099-01", vence_el: "2099-01-10", monto: null, estado: "sin_monto", cobro: null },
  ],
  avisos: [],
};

const LISTA: Alquileres = {
  contratos: [
    {
      id: 5,
      inmueble: "Calle Falsa 123",
      locatario: "Inquilina",
      inicio_el: "2026-01-01",
      fin_el: "2027-12-31",
      moneda: "ARS",
      indice: "IPC",
      estado: "vigente",
      monto_actual: 112500,
      proximo_ajuste_el: "2027-01-01",
    },
  ],
  avisos: [
    {
      tipo: "ajuste",
      contrato_id: 5,
      inmueble: "Calle Falsa 123",
      fecha: "2027-01-01",
      mensaje: "Desde el 01/01/2027 el alquiler pasa de $ 112.500 a $ 120.000 (+6,7 %).",
      whatsapp: WHATSAPP,
    },
    {
      tipo: "falta_indice",
      contrato_id: 5,
      inmueble: "Calle Falsa 123",
      fecha: "2027-01-01",
      mensaje: "Falta cargar el IPC de noviembre de 2026 para calcular el ajuste del 01/01/2027.",
      whatsapp: null,
    },
  ],
};

function simularApi() {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "GET /api/panel/alquileres") return json(LISTA);
    if (ruta === "GET /api/panel/alquileres/5") return json(DETALLE);
    if (ruta === "POST /api/panel/alquileres") return json(DETALLE, 201);
    if (ruta === "POST /api/panel/alquileres/5/cobros") return json(DETALLE, 201);
    if (ruta === "DELETE /api/panel/cobros-alquiler/40") return json(DETALLE);
    if (ruta === "GET /api/propiedades") return json([]);
    if (ruta === "GET /api/panel/indices") {
      return json({ valores: [{ serie: "IPC", periodo: "2026-10", valor: 118 }], tipos_cambio: [] });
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
  return llamada![1]!.body ? (JSON.parse(String(llamada![1]!.body)) as Record<string, unknown>) : null;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("alquileres en el panel", () => {
  it("la lista muestra los avisos con el WhatsApp para el inquilino y el contador en el menú", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/alquileres", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Alquileres" })).toBeInTheDocument();
    const avisos = await screen.findByRole("region", { name: "Avisos" });
    expect(within(avisos).getByText(/pasa de \$ 112\.500 a \$ 120\.000/)).toBeInTheDocument();
    expect(within(avisos).getByRole("link", { name: "Avisar al inquilino" })).toHaveAttribute(
      "href",
      WHATSAPP,
    );
    expect(within(avisos).getByRole("link", { name: "Cargar índice" })).toHaveAttribute(
      "href",
      "/panel/indices",
    );

    const fila = screen.getByRole("row", { name: /Calle Falsa 123/ });
    expect(within(fila).getByText("$ 112.500")).toBeInTheDocument();
    expect(within(fila).getByText("01/01/2027")).toBeInTheDocument();

    const menu = screen.getByRole("navigation", { name: "Panel" });
    expect(within(menu).getByRole("link", { name: /Alquileres/ })).toHaveTextContent("2");
    expect(within(menu).getByRole("link", { name: "Índices" })).toBeInTheDocument();
    expect(within(menu).queryByRole("link", { name: "Proyectos" })).toBeNull();
  });

  it("nuevo contrato: la Ley 27.551 fija ICL anual y se manda lo que valida la API", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/alquileres/nuevo", patron: "/panel/*" });
    fireEvent.click(await screen.findByRole("button", { name: "Crear contrato" }));
    expect(await screen.findByText("Escribí la dirección del inmueble")).toBeInTheDocument();
    expect(screen.getByText("Hay datos para revisar.")).toBeInTheDocument();
    expect(api.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);

    const escribir = (etiqueta: string, valor: string) =>
      fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
    escribir("Dirección del inmueble", "Calle Falsa 123");
    escribir("Locador: nombre", "Locador");
    escribir("Locatario: nombre", "Inquilina");
    escribir("Locatario: teléfono", "000 0000-0000");
    escribir("Empieza el", "2025-03-01");
    escribir("Termina el", "2028-02-29");
    escribir("Alquiler inicial por mes", "500.000");
    fireEvent.change(screen.getByLabelText("Régimen"), { target: { value: "ley_27551" } });
    expect(screen.getByLabelText("Índice")).toBeDisabled();
    expect(screen.getByLabelText("Índice")).toHaveValue("ICL");
    fireEvent.click(screen.getByRole("button", { name: "Crear contrato" }));

    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/alquileres")).toEqual({
        ...DATOS,
        inmueble: "Calle Falsa 123",
        inicio_el: "2025-03-01",
        fin_el: "2028-02-29",
        monto_inicial: 500000,
        regimen: "ley_27551",
        ajuste: { indice: "ICL", frecuencia_meses: 12, atraso_meses: 0 },
      }),
    );
    expect(await screen.findByRole("heading", { name: "Calle Falsa 123" })).toBeInTheDocument();
  });

  it("la ficha muestra el cuadro de ajustes, qué índice falta y registra cobros", async () => {
    const api = simularApi();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderizar(<RutasPanel />, { ruta: "/panel/alquileres/5", patron: "/panel/*" });
    const cuadro = await screen.findByRole("region", { name: "Cuadro de ajustes" });
    expect(within(cuadro).getByText("1,1250")).toBeInTheDocument();
    expect(within(cuadro).getByText("Falta el IPC de noviembre de 2026")).toBeInTheDocument();

    const cobros = screen.getByRole("region", { name: "Cobros" });
    // Solo meses hasta hoy: el de 2099 no aparece.
    expect(within(cobros).queryByText(/2099/)).toBeNull();
    const form = within(cobros).getByRole("form", { name: "Registrar cobro" });
    expect(within(form).getByLabelText("Mes")).toHaveValue("2026-02");
    expect(within(form).getByLabelText("Monto cobrado")).toHaveValue("100000");
    fireEvent.change(within(form).getByLabelText("Medio"), { target: { value: "efectivo" } });
    fireEvent.click(within(form).getByRole("button", { name: "Registrar cobro" }));
    await waitFor(() =>
      expect(cuerpoDe(api, "POST /api/panel/alquileres/5/cobros")).toMatchObject({
        periodo: "2026-02",
        monto: 100000,
        medio: "efectivo",
        nota: null,
      }),
    );

    fireEvent.click(within(cobros).getByRole("button", { name: "Borrar el cobro de enero de 2026" }));
    await waitFor(() => expect(cuerpoDe(api, "DELETE /api/panel/cobros-alquiler/40")).toBeNull());
  });

  it("en Índices, ventas carga solo IPC e ICL y no ve el tipo de cambio", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/indices", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Índices" })).toBeInTheDocument();
    const opciones = within(screen.getByLabelText("Índice")).getAllByRole("option");
    expect(opciones.map((o) => o.textContent)).toEqual(["IPC (INDEC)", "ICL (BCRA)"]);
    expect(screen.getByRole("table", { name: "Valores de IPC cargados" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Tipo de cambio" })).toBeNull();
  });
});
