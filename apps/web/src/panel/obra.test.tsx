import { CABECERA_CSRF, type Certificado, type TableroObra } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";

const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};
const COMPROBANTE = "0b4e7d62-5f0c-4a39-9a43-2f1d0c9e8b11.pdf";

const TABLERO: TableroObra = {
  presupuesto: { id: 3, titulo: "Obra completa", proyecto: { id: 7, nombre: "Vivienda de prueba" } },
  version: { numero: 1, moneda: "ARS", fecha: "2026-12-01", total: 1210 },
  rubros: [
    {
      ref: "mam",
      nombre: "Mampostería",
      presupuestado: 660,
      gastado: 700,
      desvio: 40,
      consumido_pct: 106.06,
      avance_pct: 50,
    },
    {
      ref: "pin",
      nombre: "Pintura",
      presupuestado: 440,
      gastado: 0,
      desvio: -440,
      consumido_pct: 0,
      avance_pct: 0,
    },
  ],
  sin_rubro: 0,
  sin_convertir: 0,
  totales: {
    presupuestado: 1100,
    gastado: 700,
    desvio: -400,
    consumido_pct: 63.64,
    total_obra: 1210,
    certificado: 363,
    cobrado: 0,
    a_cobrar: 363,
    falta_certificar: 847,
  },
  gastos: [
    {
      id: 1,
      fecha: "2026-12-05",
      rubro_ref: "mam",
      rubro: "Mampostería",
      proveedor: { id: 4, nombre: "Corralón de prueba" },
      descripcion: "Ladrillos",
      moneda: "ARS",
      monto: 700,
      tipo_cambio: null,
      monto_presupuesto: 700,
      comprobante: COMPROBANTE,
      cargado_por: "Persona",
      cargado_el: "2026-12-05T12:00:00.000Z",
      anulado: null,
    },
  ],
  certificados: [
    {
      id: 9,
      numero: 1,
      estado: "emitido",
      fecha: "2026-12-10",
      moneda: "ARS",
      monto: 363,
      emitido_el: "2026-12-10",
      cobrado_el: null,
    },
  ],
};

const BORRADOR: Certificado = {
  id: 10,
  numero: 2,
  estado: "borrador",
  fecha: "2026-12-16",
  moneda: "ARS",
  monto: 0,
  emitido_el: null,
  cobrado_el: null,
  presupuesto: TABLERO.presupuesto,
  version_numero: 1,
  revision: 1,
  rubros: [
    {
      ref: "mam",
      nombre: "Mampostería",
      precio: 726,
      anterior_pct: 50,
      acumulado_pct: 50,
      avance_pct: 0,
      monto: 0,
    },
    {
      ref: "pin",
      nombre: "Pintura",
      precio: 484,
      anterior_pct: 0,
      acumulado_pct: 0,
      avance_pct: 0,
      monto: 0,
    },
  ],
  acumulado: 363,
  total_obra: 1210,
  nota: null,
  fotos: [],
  creado_por: "Persona",
  estado_por: null,
};

function simularApi() {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "GET /api/panel/presupuestos/3/obra") return json(TABLERO);
    if (ruta === "GET /api/panel/contactos")
      return json([
        {
          id: 4,
          tipo: "proveedor",
          nombre: "Corralón de prueba",
          telefono: null,
          email: null,
          cuit: null,
          notas: null,
        },
        { id: 5, tipo: "cliente", nombre: "Cliente", telefono: null, email: null, cuit: null, notas: null },
      ]);
    if (ruta === "POST /api/panel/presupuestos/3/gastos") {
      return json(
        {
          ...TABLERO.gastos[0],
          id: 2,
          ...JSON.parse(String(init!.body)),
          rubro: null,
          proveedor: null,
          monto_presupuesto: 50,
        },
        201,
      );
    }
    if (ruta === "GET /api/panel/certificados/10") return json(BORRADOR);
    if (ruta === "PUT /api/panel/certificados/10") return json({ ...BORRADOR, revision: 2 });
    return json({ error: "no_encontrado", mensaje: "No existe." }, 404);
  });
  vi.stubGlobal("fetch", api);
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("obra en el panel", () => {
  it("muestra el resumen, el desvío por rubro y los comprobantes privados", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3/obra", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Obra: Obra completa" })).toBeInTheDocument();
    const resumen = screen.getByLabelText("Resumen de la obra");
    expect(within(resumen).getByText("Saldo a cobrar").nextSibling).toHaveTextContent("$ 363");
    expect(within(resumen).getByText("Falta certificar").nextSibling).toHaveTextContent("$ 847");

    const rubros = screen.getByRole("region", { name: "Presupuestado contra real por rubro" });
    const mam = within(rubros).getByText("Mampostería").closest("tr")!;
    expect(mam).toHaveTextContent("+$ 40");
    expect(within(mam).getByRole("img")).toHaveAccessibleName(
      "Gastado 106,06 % de lo presupuestado; certificado 50 %",
    );

    const gastos = screen.getByRole("region", { name: "Gastos cargados" });
    expect(within(gastos).getByRole("link", { name: "Ver" })).toHaveAttribute(
      "href",
      `/api/panel/archivos/obra/${COMPROBANTE}`,
    );
    expect(screen.getByRole("link", { name: "Certificado n.º 1" })).toHaveAttribute(
      "href",
      "/panel/certificados/9",
    );
  });

  it("carga un gasto con el token CSRF y no deja elegir clientes como proveedor", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3/obra", patron: "/panel/*" });
    const form = await screen.findByRole("form", { name: "Nuevo gasto" });
    const proveedor = within(form).getByLabelText("Proveedor (opcional)");
    await waitFor(() =>
      expect(within(proveedor).getByRole("option", { name: "Corralón de prueba" })).toBeInTheDocument(),
    );
    expect(within(proveedor).queryByRole("option", { name: "Cliente" })).toBeNull();

    fireEvent.click(within(form).getByRole("button", { name: "Cargar gasto" }));
    expect(await within(form).findByText("Escribí qué se compró o qué se pagó.")).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText("Descripción"), { target: { value: "Flete" } });
    fireEvent.change(within(form).getByLabelText("Monto con IVA"), { target: { value: "1.234,5" } });
    fireEvent.click(within(form).getByRole("button", { name: "Cargar gasto" }));
    expect(await within(form).findByText("Gasto cargado: Flete.")).toBeInTheDocument();
    const pedido = api.mock.calls.find(([, init]) => init?.method === "POST")![1]!;
    expect((pedido.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
    expect(JSON.parse(String(pedido.body))).toMatchObject({
      descripcion: "Flete",
      monto: 1234.5,
      moneda: "ARS",
      rubro_ref: null,
      proveedor_id: null,
      comprobante: null,
    });
  });

  it("el certificado en borrador calcula lo que se cobra y no deja bajar del avance anterior", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/certificados/10", patron: "/panel/*" });
    const mam = await screen.findByLabelText("Avance acumulado de Mampostería");
    const montos = screen.getByLabelText("Montos del certificado");

    fireEvent.change(mam, { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar el borrador" }));
    expect(
      await screen.findByText("Revisá el avance de «Mampostería»: entre el anterior y 100 %."),
    ).toBeInTheDocument();
    expect(api.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);

    // 25 puntos más de mampostería (726) y 10 % de pintura (484): 181,50 + 48,40.
    fireEvent.change(mam, { target: { value: "75" } });
    fireEvent.change(screen.getByLabelText("Avance acumulado de Pintura"), { target: { value: "10" } });
    expect(within(montos).getByText("A cobrar con este certificado").nextSibling).toHaveTextContent(
      "$ 229,90",
    );

    fireEvent.click(screen.getByRole("button", { name: "Guardar el borrador" }));
    await waitFor(() => expect(api.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(true));
    const pedido = api.mock.calls.find(([, init]) => init?.method === "PUT")![1]!;
    expect(JSON.parse(String(pedido.body))).toMatchObject({
      revision: 1,
      avances: [
        { rubro_ref: "mam", acumulado_pct: 75 },
        { rubro_ref: "pin", acumulado_pct: 10 },
      ],
    });
  });
});
