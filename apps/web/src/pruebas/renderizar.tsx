import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";

/** Renderiza con los mismos proveedores que la app: datos (sin reintentos) y rutas. */
export function renderizar(
  ui: ReactNode,
  { ruta = "/", patron = "*" }: { ruta?: string; patron?: string } = {},
) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={cliente}>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path={patron} element={ui} />
          <Route path="*" element={<p>Otra página</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
