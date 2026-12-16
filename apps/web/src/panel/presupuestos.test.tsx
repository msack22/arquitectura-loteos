import { CABECERA_CSRF, calcularPresupuesto, type Presupuesto, type VersionDetalle } from "@asociados/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderizar } from "../pruebas/renderizar";
import RutasPanel from "./RutasPanel";

const SESION = {
  usuario: { id: 2, nombre: "Persona de arquitectura", rol: "arquitectura" },
  csrf: "c".repeat(43),
};

const rubros = [
  {
    ref: "r1",
    nombre: "Mampostería",
    items: [
      {
        ref: "i1",
        descripcion: "Muro",
        unidad: "m2" as const,
        cantidad: 10,
        precio_materiales: 100,
        precio_mano_obra: 50,
      },
    ],
  },
];

function version(numero: number, estado: VersionDetalle["estado"], factor = 1): VersionDetalle {
  const base = {
    moneda: "ARS" as const,
    tipo_cambio: null,
    gastos_generales_pct: 10,
    iva_pct: 0,
    rubros: rubros.map((r) => ({
      ...r,
      items: r.items.map((i) => ({
        ...i,
        precio_materiales: Math.round(i.precio_materiales * factor * 100) / 100,
        precio_mano_obra: Math.round(i.precio_mano_obra * factor * 100) / 100,
      })),
    })),
  };
  const { rubros: calculados, totales } = calcularPresupuesto(base);
  return {
    ...base,
    numero,
    estado,
    revision: 2,
    fecha: "2026-12-01",
    total: totales.total,
    creada_el: "2026-12-01T12:00:00.000Z",
    enviada_el: estado === "borrador" ? null : "2026-12-02",
    respondida_el: null,
    notas: null,
    rubros: calculados,
    totales,
    origen: numero === 1 ? null : { desde: 1, actualizacion: { tipo: "porcentaje", porcentaje: 10 }, factor },
    creada_por: "Persona",
    estado_nota: null,
    estado_por: null,
  };
}

const V1 = version(1, "enviado");
const V2 = version(2, "borrador", 1.1);
const resumen = ({
  numero,
  estado,
  moneda,
  fecha,
  total,
  creada_el,
  enviada_el,
  respondida_el,
}: VersionDetalle) => ({
  numero,
  estado,
  moneda,
  fecha,
  total,
  creada_el,
  enviada_el,
  respondida_el,
});
const PRESUPUESTO: Presupuesto = {
  id: 3,
  proyecto: { id: 7, nombre: "Vivienda de prueba" },
  titulo: "Obra completa",
  creado_el: "2026-12-01T12:00:00.000Z",
  versiones: [resumen(V2), resumen(V1)],
};
const COMPARACION = {
  a: resumen(V1),
  b: resumen(V2),
  moneda: "ARS",
  conversion: null,
  rubros: [
    {
      ref: "r1",
      nombre: "Mampostería",
      a: 1500,
      b: 1650,
      diferencia: 150,
      variacion_pct: 10,
      items: [
        {
          ref: "i1",
          descripcion: "Muro",
          unidad: "m2",
          a: { cantidad: 10, precio_unitario: 150, subtotal: 1500 },
          b: { cantidad: 10, precio_unitario: 165, subtotal: 1650 },
          diferencia: 150,
        },
      ],
    },
  ],
  totales: { a: 1650, b: 1815, diferencia: 165, variacion_pct: 10 },
};

function simularApi() {
  const json = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
  const api = vi.fn(async (url: string, init?: RequestInit) => {
    const ruta = `${init?.method ?? "GET"} ${url}`;
    if (ruta === "GET /api/auth/sesion") return json(SESION);
    if (ruta === "GET /api/panel/presupuestos/3") return json(PRESUPUESTO);
    if (ruta === "GET /api/panel/presupuestos/3/versiones/1") return json(V1);
    if (ruta === "GET /api/panel/presupuestos/3/versiones/2") return json(V2);
    if (ruta === "PUT /api/panel/presupuestos/3/versiones/2") return json({ ...V2, revision: 3 });
    if (ruta === "GET /api/panel/presupuestos/3/comparar?a=1&b=2") return json(COMPARACION);
    if (ruta === "GET /api/panel/indices")
      return json({ valores: [{ serie: "ICC", periodo: "2026-11", valor: 104.9 }], tipos_cambio: [] });
    return json({ error: "no_encontrado", mensaje: "No existe." }, 404);
  });
  vi.stubGlobal("fetch", api);
  return api;
}

afterEach(() => vi.unstubAllGlobals());

describe("presupuestos en el panel", () => {
  it("abre la última versión, recalcula al editar y guarda con la revisión y el token CSRF", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3", patron: "/panel/*" });
    expect(await screen.findByRole("heading", { name: "Obra completa" })).toBeInTheDocument();
    const versiones = screen.getByRole("navigation", { name: "Versiones" });
    expect(within(versiones).getByRole("button", { current: "page" })).toHaveTextContent("Versión 2");
    expect(screen.getByRole("link", { name: "Descargar PDF" })).toHaveAttribute(
      "href",
      "/api/panel/presupuestos/3/versiones/2/pdf",
    );

    const cantidad = await screen.findByLabelText("Cantidad del ítem 1.1");
    fireEvent.change(cantidad, { target: { value: "20" } });
    const totales = screen.getByLabelText("Totales del presupuesto");
    // 20 m² × (110 + 55) = 3.300 de costo directo; más 10 % de gastos generales = 3.630.
    expect(within(totales).getByText("$ 3.300")).toBeInTheDocument();
    expect(within(totales).getByText("$ 3.630")).toBeInTheDocument();
    expect(screen.getByText("Hay cambios sin guardar.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/api/panel/presupuestos/3/versiones/2",
        expect.objectContaining({ method: "PUT" }),
      ),
    );
    const pedido = api.mock.calls.find(([, init]) => init?.method === "PUT")![1]!;
    expect((pedido.headers as Record<string, string>)[CABECERA_CSRF]).toBe(SESION.csrf);
    expect(JSON.parse(String(pedido.body))).toMatchObject({
      revision: 2,
      gastos_generales_pct: 10,
      rubros: [
        { ref: "r1", items: [{ ref: "i1", cantidad: 20, precio_materiales: 110, precio_mano_obra: 55 }] },
      ],
    });
  });

  it("no guarda con números mal escritos", async () => {
    const api = simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3", patron: "/panel/*" });
    fireEvent.change(await screen.findByLabelText("Materiales del ítem 1.1"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    expect(await screen.findByText("Revisá los números del ítem 1.1.")).toBeInTheDocument();
    expect(api.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("compara con la versión anterior y muestra la variación", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3", patron: "/panel/*" });
    const tabla = await screen.findByRole("region", { name: "Versión 1 contra versión 2" });
    const total = within(tabla).getByRole("rowheader", { name: "Total" }).closest("tr")!;
    expect(total).toHaveTextContent("$ 1.650");
    expect(total).toHaveTextContent("$ 1.815");
    expect(total).toHaveTextContent("+10 %");
  });

  it("una versión enviada se ve sin editar y ofrece registrar la respuesta del cliente", async () => {
    simularApi();
    renderizar(<RutasPanel />, { ruta: "/panel/presupuestos/3?v=1", patron: "/panel/*" });
    expect(await screen.findByRole("button", { name: "El cliente la aprobó" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar borrador" })).toBeNull();
    expect(screen.getByRole("region", { name: "Ítems de Mampostería" })).toHaveTextContent("Muro");
  });
});
