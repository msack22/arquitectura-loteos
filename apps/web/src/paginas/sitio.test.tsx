import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reiniciarConfiguracion } from "../datos/configuracion";
import { renderizar } from "../pruebas/renderizar";
import { Inicio } from "./Inicio";
import { Listado } from "./Listado";
import { Propiedad } from "./Propiedad";

const leer = (archivo: string) => readFileSync(resolve(process.cwd(), "src/pruebas", archivo), "utf8");
const ARCHIVOS: Record<string, string> = {
  "/api/propiedades": leer("propiedades-ejemplo.json"),
  "/api/loteos/1": leer("lotes-ejemplo.geojson"),
  "/api/loteos/2": leer("lotes-ejemplo.geojson"),
};

beforeEach(() => {
  reiniciarConfiguracion();
  window.ASOCIADOS_CONFIG = { googleMapsKey: "", whatsapp: "5490000000000" };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(ARCHIVOS[url] ? new Response(ARCHIVOS[url]) : new Response("", { status: 404 })),
    ),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete window.ASOCIADOS_CONFIG;
});

/** Muestra la URL actual para verificar navegaciones. */
function Ubicacion() {
  const { pathname, search } = useLocation();
  return <output aria-label="URL">{pathname + search}</output>;
}
const tarjetas = () => screen.getAllByRole("article").map((a) => within(a).getByRole("heading").textContent);

describe("listado", () => {
  it("muestra solo la operación de la sección, de la más reciente a la más vieja", async () => {
    renderizar(<Listado operacion="alquiler" />);
    expect(await screen.findByRole("heading", { name: "4 resultados" })).toBeInTheDocument();
    expect(tarjetas()[0]).toBe("Cabaña turística cerca del río");
  });

  it("lee los filtros de la URL e ignora los inválidos", async () => {
    renderizar(<Listado operacion="venta" />, { ruta: "/venta?tipo=casa&dormitorios=muchos" });
    expect(await screen.findByRole("heading", { name: "1 resultado" })).toBeInTheDocument();
    expect(tarjetas()).toEqual(["Casa moderna con pileta y quincho"]);
  });

  it("aplica filtros desde el panel, los guarda en la URL y los limpia", async () => {
    renderizar(
      <>
        <Listado operacion="venta" />
        <Ubicacion />
      </>,
      { ruta: "/venta" },
    );
    await screen.findByRole("heading", { name: "6 resultados" });
    const panel = screen.getByRole("search", { name: "Filtrar propiedades" });
    fireEvent.change(within(panel).getByLabelText("Barrio"), { target: { value: "Centro" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Filtrar" }));

    expect(await screen.findByRole("heading", { name: "2 resultados" })).toBeInTheDocument();
    expect(screen.getByLabelText("URL")).toHaveTextContent("/venta?barrio=Centro");

    fireEvent.click(within(panel).getByRole("button", { name: "Limpiar filtros" }));
    expect(await screen.findByRole("heading", { name: "6 resultados" })).toBeInTheDocument();
  });

  it("ordena por precio con las que dicen Consultar al final", async () => {
    renderizar(<Listado operacion="venta" />, { ruta: "/venta?orden=precio_asc" });
    await screen.findByRole("heading", { name: "6 resultados" });
    const precios = screen.getAllByRole("article").map((a) => a.querySelector("strong")?.textContent);
    expect(precios).toEqual(["US$ 73.000", "US$ 75.000", "US$ 95.000", "—", "US$ 210.000", "Consultar"]);
  });

  it("avisa cuando no hay resultados", async () => {
    renderizar(<Listado operacion="venta" />, { ruta: "/venta?q=castillo" });
    expect(await screen.findByText("No encontramos propiedades con esos filtros.")).toBeInTheDocument();
  });
});

describe("ficha de propiedad", () => {
  const ficha = (ruta: string) =>
    renderizar(
      <>
        <Routes>
          <Route path="/propiedad/:idSlug" element={<Propiedad />} />
          <Route path="*" element={null} />
        </Routes>
        <Ubicacion />
      </>,
      { ruta },
    );

  it("muestra datos, servicios y WhatsApp con la referencia de la propiedad", async () => {
    ficha("/propiedad/3-casa-moderna-con-pileta");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Casa moderna con pileta y quincho" }),
    ).toBeInTheDocument();
    expect(screen.getByText("US$ 210.000")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Servicios" })).getByText("Pileta")).toBeInTheDocument();
    const whatsapp = await screen.findByRole("link", { name: "Consultar por WhatsApp" });
    expect(decodeURIComponent(whatsapp.getAttribute("href")!)).toContain("(ref. 3)");
    fireEvent.click(whatsapp);
    expect(fetch).toHaveBeenCalledWith(
      "/api/consultas",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ origen: "ficha", propiedad_id: 3 }) }),
    );
    expect(screen.getByRole("region", { name: "Otras propiedades" })).toBeInTheDocument();
  });

  it("redirige las URLs con otro texto a la dirección canónica", async () => {
    ficha("/propiedad/3-titulo-viejo");
    await waitFor(() =>
      expect(screen.getByLabelText("URL")).toHaveTextContent("/propiedad/3-casa-moderna-con-pileta"),
    );
  });

  it("muestra página no encontrada para ids que no existen", async () => {
    ficha("/propiedad/999-no-existe");
    expect(await screen.findByRole("heading", { name: "No encontramos esta página" })).toBeInTheDocument();
  });

  it("cada loteo tiene su propio plano interactivo", async () => {
    ficha("/propiedad/2-solares-de-ejemplo-con-arboleda");
    expect(await screen.findByRole("heading", { name: "Plano del loteo" })).toBeInTheDocument();
    expect(await screen.findByRole("group", { name: /Plano del loteo/ })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Lotes del loteo" })).toBeInTheDocument();
  });

  it("un loteo sin plano cargado lo avisa en vez de mostrar un error", async () => {
    delete ARCHIVOS["/api/loteos/1"];
    try {
      ficha("/propiedad/1-loteo-de-ejemplo");
      expect(await screen.findByText(/Estamos preparando el plano/)).toBeInTheDocument();
    } finally {
      ARCHIVOS["/api/loteos/1"] = leer("lotes-ejemplo.geojson");
    }
  });

  it("una propiedad vendida no muestra precio", async () => {
    ficha("/propiedad/8-casa-quinta-con-parque");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText("US$ 180.000")).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Consultar por otras propiedades" })).toBeInTheDocument();
  });
});

describe("portada", () => {
  it("el buscador lleva al listado con los filtros elegidos", async () => {
    renderizar(
      <>
        <Inicio />
        <Ubicacion />
      </>,
    );
    const buscador = screen.getByRole("search", { name: "Buscar propiedades" });
    fireEvent.change(within(buscador).getByLabelText("Operación"), { target: { value: "alquiler" } });
    fireEvent.change(within(buscador).getByLabelText("Tipo"), { target: { value: "casa" } });
    fireEvent.change(within(buscador).getByPlaceholderText("Barrio o localidad"), {
      target: { value: "Sub Norte" },
    });
    fireEvent.click(within(buscador).getByRole("button", { name: "Buscar" }));
    expect(screen.getByLabelText("URL")).toHaveTextContent("/alquileres?tipo=casa&q=Sub+Norte");
  });

  it("muestra propiedades destacadas reales de cada operación", async () => {
    renderizar(<Inicio />);
    expect(await screen.findByRole("link", { name: "Casa moderna con pileta y quincho" })).toHaveAttribute(
      "href",
      "/propiedad/3-casa-moderna-con-pileta",
    );
  });
});
