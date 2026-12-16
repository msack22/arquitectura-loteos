import { BrowserRouter, Route, Routes } from "react-router";
import { SitioPublico } from "./disposicion/SitioPublico";
import { EnConstruccion } from "./paginas/EnConstruccion";
import { Estilos } from "./paginas/Estilos";
import { Inicio } from "./paginas/Inicio";
import { SECCIONES } from "./componentes/Encabezado";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<SitioPublico />}>
          <Route index element={<Inicio />} />
          {SECCIONES.slice(1).map((s) => (
            <Route key={s.ruta} path={s.ruta} element={<EnConstruccion titulo={s.etiqueta} />} />
          ))}
          <Route path="estilos" element={<Estilos />} />
          <Route path="*" element={<EnConstruccion titulo="Página no encontrada" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
