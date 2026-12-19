import { ROLES_COMERCIALES } from "@asociados/shared";
import { Navigate, Route, Routes } from "react-router";
import { useSesion } from "../datos/sesion";
import { DisposicionPanel } from "./DisposicionPanel";
import { Alquileres } from "./paginas/Alquileres";
import { Certificado } from "./paginas/Certificado";
import { Consultas } from "./paginas/Consultas";
import { Contrato } from "./paginas/Contrato";
import { EditarContrato } from "./paginas/EditarContrato";
import { Contactos } from "./paginas/Contactos";
import { EditarProyecto } from "./paginas/EditarProyecto";
import { EditarPropiedad } from "./paginas/EditarPropiedad";
import { Indices } from "./paginas/Indices";
import { Ingresar } from "./paginas/Ingresar";
import { Loteo } from "./paginas/Loteo";
import { Loteos } from "./paginas/Loteos";
import { Obra } from "./paginas/Obra";
import { Plano } from "./paginas/Plano";
import { PlantillasTramite } from "./paginas/PlantillasTramite";
import { Presupuesto } from "./paginas/Presupuesto";
import { Propiedades } from "./paginas/Propiedades";
import { Proyecto } from "./paginas/Proyecto";
import { Proyectos } from "./paginas/Proyectos";
import { Tramite } from "./paginas/Tramite";
import { Tramites } from "./paginas/Tramites";
import { Visita } from "./paginas/Visita";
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
        <Route index element={<Inicio />} />
        <Route path="propiedades" element={<Propiedades />} />
        <Route path="propiedades/nueva" element={<EditarPropiedad />} />
        <Route path="propiedades/:id" element={<EditarPropiedad />} />
        <Route path="loteos" element={<Loteos />} />
        <Route path="loteos/:id" element={<Loteo />} />
        <Route path="consultas" element={<Consultas />} />
        <Route path="alquileres" element={<Alquileres />} />
        <Route path="alquileres/nuevo" element={<EditarContrato />} />
        <Route path="alquileres/:id" element={<Contrato />} />
        <Route path="alquileres/:id/editar" element={<EditarContrato />} />
        <Route path="proyectos" element={<Proyectos />} />
        <Route path="proyectos/nuevo" element={<EditarProyecto />} />
        <Route path="proyectos/:id" element={<Proyecto />} />
        <Route path="proyectos/:id/editar" element={<EditarProyecto />} />
        <Route path="proyectos/:id/visitas/nueva" element={<Visita />} />
        <Route path="visitas/:visita" element={<Visita />} />
        <Route path="presupuestos/:id" element={<Presupuesto />} />
        <Route path="presupuestos/:id/obra" element={<Obra />} />
        <Route path="certificados/:id" element={<Certificado />} />
        <Route path="tramites" element={<Tramites />} />
        <Route path="tramites/plantillas" element={<PlantillasTramite />} />
        <Route path="tramites/:id" element={<Tramite />} />
        <Route path="planos/:id" element={<Plano />} />
        <Route path="indices" element={<Indices />} />
        <Route path="contactos" element={<Contactos />} />
        <Route path="*" element={<Inicio />} />
      </Route>
    </Routes>
  );
}

/** La primera pantalla depende del rol: ventas arranca en propiedades; arquitectura, en proyectos. */
function Inicio() {
  const rol = useSesion().data?.usuario.rol;
  const destino = rol && ROLES_COMERCIALES.includes(rol) ? "propiedades" : "proyectos";
  return <Navigate to={`/panel/${destino}`} replace />;
}
