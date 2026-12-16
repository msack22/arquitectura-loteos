import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useSesion } from "../datos/sesion";

/** Sin sesión, manda al ingreso y recuerda a dónde quería ir. La API valida igual cada pedido. */
export function RequiereSesion({ children }: { children: ReactNode }) {
  const sesion = useSesion();
  const { pathname, search } = useLocation();
  if (sesion.isPending)
    return (
      <p role="status" style={{ padding: 32 }}>
        Cargando…
      </p>
    );
  if (!sesion.data) {
    return <Navigate to={`/panel/ingresar?volver=${encodeURIComponent(pathname + search)}`} replace />;
  }
  return children;
}

/** Solo rutas del panel: evita redirecciones abiertas a otros sitios después del ingreso. */
export const destinoSeguro = (volver: string | null) =>
  volver && /^\/panel(\/[\w\-/?=&%]*)?$/.test(volver) && !volver.startsWith("/panel/ingresar")
    ? volver
    : "/panel";
