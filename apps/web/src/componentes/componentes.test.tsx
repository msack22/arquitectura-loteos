import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { useTema } from "../hooks/useTema";
import { Buscador } from "./Buscador";
import { CampoTexto } from "./Campo";
import { ChipEstado } from "./ChipEstado";
import { Pestanas } from "./Pestanas";
import { RedesSociales } from "./RedesSociales";
import { SelectorTema } from "./SelectorTema";

describe("ChipEstado", () => {
  it("muestra la etiqueta del estado", () => {
    render(<ChipEstado estado="reservado" />);
    expect(screen.getByText("Reservado")).toBeInTheDocument();
  });
});

describe("Pestanas", () => {
  const opciones = [
    { id: "a", etiqueta: "Uno" },
    { id: "b", etiqueta: "Dos" },
  ] as const;

  function Prueba() {
    const [valor, setValor] = useState<"a" | "b">("a");
    return <Pestanas etiqueta="Prueba" opciones={opciones} valor={valor} onCambiar={setValor} />;
  }

  it("cambia con clic y con flechas", () => {
    render(<Prueba />);
    fireEvent.click(screen.getByRole("tab", { name: "Dos" }));
    expect(screen.getByRole("tab", { name: "Dos" })).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Dos" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Uno" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Uno" })).toHaveFocus();
  });
});

describe("CampoTexto", () => {
  it("asocia la etiqueta y el error al campo", () => {
    render(<CampoTexto etiqueta="Precio" error="Falta el precio" />);
    const campo = screen.getByLabelText("Precio");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAccessibleDescription("Falta el precio");
  });
});

describe("Buscador", () => {
  it("envía los criterios sin espacios sobrantes", () => {
    let recibido: unknown;
    render(<Buscador onBuscar={(c) => (recibido = c)} />);
    fireEvent.change(screen.getByPlaceholderText("Barrio o localidad"), { target: { value: "  Centro " } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(recibido).toEqual({ operacion: "venta", tipo: "casa", zona: "Centro" });
  });
});

describe("tema del panel", () => {
  function Panel() {
    const { tema, alternar } = useTema();
    return (
      <div data-testid="panel" data-tema={tema}>
        <SelectorTema tema={tema} onAlternar={alternar} />
      </div>
    );
  }

  it("arranca claro, alterna a oscuro y lo recuerda", () => {
    const { unmount } = render(<Panel />);
    expect(screen.getByTestId("panel")).toHaveAttribute("data-tema", "claro");
    fireEvent.click(screen.getByRole("button", { name: "Tema oscuro" }));
    expect(screen.getByTestId("panel")).toHaveAttribute("data-tema", "oscuro");
    unmount();
    render(<Panel />);
    expect(screen.getByTestId("panel")).toHaveAttribute("data-tema", "oscuro");
  });
});

describe("RedesSociales", () => {
  it("enlaza Instagram y Facebook en otra pestaña sin exponer la página", () => {
    render(<RedesSociales />);
    const enlaces = screen.getAllByRole("link");
    expect(enlaces.map((a) => a.getAttribute("href"))).toEqual([
      "https://www.instagram.com/estudiosaasociados/",
      "https://www.facebook.com/AsociadosPropiedades/",
    ]);
    for (const a of enlaces) {
      expect(a).toHaveAttribute("target", "_blank");
      expect(a).toHaveAttribute("rel", "noopener noreferrer");
    }
  });
});
