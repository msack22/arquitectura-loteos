import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { ConAvisoDePrueba } from "./componentes/AvisoPrueba";
import { crearClienteConsultas } from "./datos/consultas";
import { SitioPublico } from "./disposicion/SitioPublico";
import { Arquitectura } from "./paginas/Arquitectura";
import { Estilos } from "./paginas/Estilos";
import { Inicio } from "./paginas/Inicio";
import { Listado } from "./paginas/Listado";
import { NoEncontrada } from "./paginas/NoEncontrada";
import { Propiedad } from "./paginas/Propiedad";
import { QuienesSomos } from "./paginas/QuienesSomos";

const RutasPanel = lazy(() => import("./panel/RutasPanel"));
const Portal = lazy(() => import("./paginas/Portal"));

/** Mismas URLs que el sitio actual, para no perder enlaces ni posicionamiento. */
export function App() {
  const [clienteConsultas] = useState(crearClienteConsultas);
  return (
    <QueryClientProvider client={clienteConsultas}>
      <ConAvisoDePrueba>
        <BrowserRouter>
          <Routes>
            <Route
              path="panel/*"
              element={
                <Suspense fallback={<p role="status">Cargando el panel…</p>}>
                  <RutasPanel />
                </Suspense>
              }
            />
            {/* El portal del cliente va sin el encabezado del sitio: es una página privada de su obra. */}
            <Route
              path="portal/:token"
              element={
                <Suspense fallback={<p role="status">Cargando…</p>}>
                  <Portal />
                </Suspense>
              }
            />
            <Route element={<SitioPublico />}>
              <Route index element={<Inicio />} />
              <Route path="venta" element={<Listado key="venta" operacion="venta" />} />
              <Route path="alquileres" element={<Listado key="alquiler" operacion="alquiler" />} />
              <Route path="loteos" element={<Listado key="loteo" operacion="loteo" />} />
              <Route path="propiedad/:idSlug" element={<Propiedad />} />
              <Route path="arquitectura-e-ingenieria" element={<Arquitectura />} />
              <Route path="quienes-somos" element={<QuienesSomos />} />
              <Route path="estilos" element={<Estilos />} />
              <Route path="*" element={<NoEncontrada />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ConAvisoDePrueba>
    </QueryClientProvider>
  );
}
