import type { EventoChat } from "@asociados/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENTO_LOTES_ASISTENTE } from "../datos/asistente";
import { reiniciarConfiguracion } from "../datos/configuracion";
import { renderizar } from "../pruebas/renderizar";
import { Asistente, sinMarkdown } from "./Asistente";

const ID = "6f1b0f5e-9a7e-4c43-9a59-2a8b8f0f6c11";

const sse = (eventos: EventoChat[]) =>
  new Response(eventos.map((e) => `event: ${e.tipo}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });

const RESPUESTA: EventoChat[] = [
  { tipo: "texto", texto: "Encontré un terreno <b>a tu medida</b>." },
  {
    tipo: "propiedades",
    propiedades: [
      {
        id: 4,
        titulo: "Terreno en Pueblo Belgrano",
        operacion: "venta",
        tipo: "terreno",
        precio: { monto: 38000, moneda: "USD" },
        ubicacion: "Pueblo Belgrano",
        url: "/propiedades/4-terreno-en-pueblo-belgrano",
        foto: null,
      },
    ],
  },
  { tipo: "lotes", lotes: [{ propiedad_id: 1, lote_id: "M1-L05" }] },
  { tipo: "whatsapp", mensaje: 'Hola, vengo del asistente del sitio. Me interesan: "Terreno" (ref. 4).' },
  { tipo: "fin", conversacion: ID },
];

let respuestas: Array<() => Response>;
const pedidosAlChat = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => url === "/api/chat")
    .map(([, init]) => JSON.parse(String(init?.body)) as unknown);

beforeEach(() => {
  reiniciarConfiguracion();
  window.ASOCIADOS_CONFIG = { googleMapsKey: "", whatsapp: "5490000000000" };
  respuestas = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url === "/api/chat") return Promise.resolve((respuestas.shift() ?? (() => sse(RESPUESTA)))());
      return Promise.resolve(new Response("", { status: url === "/api/consultas" ? 201 : 404 }));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete window.ASOCIADOS_CONFIG;
});

function abrir() {
  renderizar(<Asistente />);
  fireEvent.click(screen.getByRole("button", { name: "¿Qué estás buscando?" }));
  return screen.getByRole("dialog", { name: "Asistente de búsqueda" });
}

describe("asistente de búsqueda", () => {
  it("responde una sugerencia con texto plano, tarjetas, lotes y WhatsApp", async () => {
    const lotes = vi.fn();
    window.addEventListener(EVENTO_LOTES_ASISTENTE, lotes);
    const panel = abrir();
    fireEvent.click(within(panel).getByRole("button", { name: "Busco terreno de hasta USD 40.000" }));

    expect(await within(panel).findByText("Encontré un terreno <b>a tu medida</b>.")).toBeInTheDocument();
    expect(panel.querySelector("b")).toBeNull();
    const tarjetas = within(panel).getByRole("list", { name: "Propiedades sugeridas" });
    expect(within(tarjetas).getByText("US$ 38.000")).toBeInTheDocument();
    expect(within(tarjetas).getByRole("link", { name: "Ver ficha" })).toHaveAttribute(
      "href",
      "/propiedades/4-terreno-en-pueblo-belgrano",
    );

    const whatsapp = await within(panel).findByRole("link", { name: "Seguir por WhatsApp" });
    expect(whatsapp.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/5490000000000\?text=/);
    expect(decodeURIComponent(whatsapp.getAttribute("href")!)).toContain("ref. 4");
    expect(whatsapp).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(whatsapp);
    expect(fetch).toHaveBeenCalledWith("/api/consultas", expect.objectContaining({ method: "POST" }));

    expect(lotes).toHaveBeenCalledTimes(1);
    expect((lotes.mock.calls[0]![0] as CustomEvent).detail).toEqual([{ propiedad_id: 1, lote_id: "M1-L05" }]);
    window.removeEventListener(EVENTO_LOTES_ASISTENTE, lotes);
    expect(pedidosAlChat()).toEqual([{ conversacion: null, mensaje: "Busco terreno de hasta USD 40.000" }]);
  });

  it("sigue la misma conversación y envía con Enter", async () => {
    const panel = abrir();
    const entrada = within(panel).getByRole("textbox", { name: "Tu mensaje" });
    fireEvent.change(entrada, { target: { value: "Hola" } });
    fireEvent.keyDown(entrada, { key: "Enter" });
    await within(panel).findByRole("link", { name: "Seguir por WhatsApp" });

    fireEvent.change(entrada, { target: { value: "  ¿Y más barato?  " } });
    fireEvent.click(within(panel).getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(pedidosAlChat()).toHaveLength(2));
    expect(pedidosAlChat()[1]).toEqual({ conversacion: ID, mensaje: "¿Y más barato?" });
    expect(entrada).toHaveAttribute("maxLength", "500");
  });

  it("si la API falla, avisa y ofrece probar de nuevo", async () => {
    respuestas.push(() => new Response("", { status: 503 }));
    const panel = abrir();
    fireEvent.click(within(panel).getByRole("button", { name: "Alquileres de 2 dormitorios" }));
    expect(await within(panel).findByText(/No pudimos responder ahora/)).toBeInTheDocument();
    expect(within(panel).getByRole("textbox", { name: "Tu mensaje" })).not.toBeDisabled();
  });

  it("descarta eventos desconocidos y muestra los errores del asistente", async () => {
    respuestas.push(
      () =>
        new Response(
          'event: x\ndata: {"tipo":"html","html":"<img>"}\n\nevent: error\ndata: {"tipo":"error","mensaje":"Llegaste al límite."}\n\n',
        ),
    );
    const panel = abrir();
    fireEvent.click(within(panel).getByRole("button", { name: "Alquileres de 2 dormitorios" }));
    expect(await within(panel).findByText("Llegaste al límite.")).toBeInTheDocument();
    expect(panel.querySelector("img")).toBeNull();
  });

  it("cierra con Escape y devuelve el foco al botón", async () => {
    const panel = abrir();
    expect(within(panel).getByRole("textbox", { name: "Tu mensaje" })).toHaveFocus();
    act(() => {
      fireEvent.keyDown(within(panel).getByRole("textbox"), { key: "Escape" });
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "¿Qué estás buscando?" })).toHaveFocus();
  });

  it("saca el Markdown que escriba el modelo", () => {
    expect(sinMarkdown("## Opciones\n* **Dúplex** – USD 73 000\n- __Terreno__")).toBe(
      "Opciones\n- Dúplex – USD 73 000\n- Terreno",
    );
  });
});
