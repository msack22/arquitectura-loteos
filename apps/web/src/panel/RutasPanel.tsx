import { Navigate, Route, Routes } from "react-router";
import { DisposicionPanel } from "./DisposicionPanel";
import { Consultas } from "./paginas/Consultas";
import { EditarPropiedad } from "./paginas/EditarPropiedad";
import { Ingresar } from "./paginas/Ingresar";
import { Loteo } from "./paginas/Loteo";
import { Loteos } from "./paginas/Loteos";
import { Propiedades } from "./paginas/Propiedades";
import { RequiereSesion } from "./RequiereSesion";

/** Rutas bajo /panel. Se cargan aparte: quien visita el sitio público no baja el código del panel. */
export default function RutasPanel() {
  return (
    <Routes>
      <Route path="ingresar" element={<Ingresar />} />
      <Route
        element={
          <RequiereSesion>
            <DisposicionPanel />
          </RequiereSesion>
        }
      >
        <Route index element={<Navigate to="propiedades" replace />} />
        <Route path="propiedades" element={<Propiedades />} />
        <Route path="propiedades/nueva" element={<EditarPropiedad />} />
        <Route path="propiedades/:id" element={<EditarPropiedad />} />
        <Route path="loteos" element={<Loteos />} />
        <Route path="loteos/:id" element={<Loteo />} />
        <Route path="consultas" element={<Consultas />} />
        <Route path="*" element={<Navigate to="propiedades" replace />} />
      </Route>
    </Routes>
  );
}
