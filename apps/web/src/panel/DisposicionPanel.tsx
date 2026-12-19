import { ETIQUETA_ROL, ROLES_ARQUITECTURA, ROLES_COMERCIALES, type Rol } from "@asociados/shared";
import { useEffect } from "react";
import { Outlet, useLocation } from "react-router";
import { BarraLateral, type GrupoNavegacion } from "../componentes/BarraLateral";
import { Boton } from "../componentes/Boton";
import { ImagenMarca } from "../componentes/ImagenMarca";
import { SelectorTema } from "../componentes/SelectorTema";
import { useAlquileres } from "../datos/alquileres";
import { useSalir, useSesion } from "../datos/sesion";
import { useVencimientos } from "../datos/tramites";
import { useTema } from "../hooks/useTema";
import estilos from "./Panel.module.css";
import { PanelInstalable } from "./PanelInstalable";

type Enlace = GrupoNavegacion["enlaces"][number] & { soloPara?: (rol: Rol) => boolean };

const GRUPOS: { titulo: string; roles: readonly Rol[]; enlaces: Enlace[] }[] = [
  {
    titulo: "Arquitectura",
    roles: ROLES_ARQUITECTURA,
    enlaces: [
      { etiqueta: "Proyectos", href: "/panel/proyectos" },
      { etiqueta: "Trámites", href: "/panel/tramites" },
      { etiqueta: "Contactos", href: "/panel/contactos" },
      { etiqueta: "Índices", href: "/panel/indices" },
    ],
  },
  {
    titulo: "Inmobiliaria",
    roles: ROLES_COMERCIALES,
    enlaces: [
      { etiqueta: "Propiedades", href: "/panel/propiedades" },
      { etiqueta: "Loteos y lotes", href: "/panel/loteos" },
      { etiqueta: "Alquileres", href: "/panel/alquileres" },
      { etiqueta: "Consultas", href: "/panel/consultas" },
      // Ventas carga el IPC y el ICL; quien ve Arquitectura ya tiene el enlace ahí.
      { etiqueta: "Índices", href: "/panel/indices", soloPara: (rol) => !ROLES_ARQUITECTURA.includes(rol) },
    ],
  },
];

export function DisposicionPanel() {
  const { tema, alternar } = useTema();
  const sesion = useSesion().data;
  const salir = useSalir();
  const { pathname } = useLocation();

  // El color de fondo del documento acompaña al tema (se ve al desplazar más allá del borde).
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, [tema]);

  // Cada persona ve solo las secciones de su rol (la API igual controla los permisos).
  const rol = sesion?.usuario.rol;
  // Avisos de vencimiento: el número al lado de "Trámites" (solo para quien ve trámites).
  const vencimientos = useVencimientos(!!rol && ROLES_ARQUITECTURA.includes(rol)).data?.length ?? 0;
  // Avisos de alquileres (ajustes, índices que faltan, cobros atrasados, fines de contrato).
  const avisosAlquiler = useAlquileres(!!rol && ROLES_COMERCIALES.includes(rol)).data?.avisos.length ?? 0;
  const contadores: Record<string, number> = {
    "/panel/tramites": vencimientos,
    "/panel/alquileres": avisosAlquiler,
  };
  const grupos = GRUPOS.filter((g) => rol && g.roles.includes(rol)).map(({ titulo, enlaces }) => ({
    titulo,
    enlaces: enlaces
      .filter((e) => !e.soloPara || (rol && e.soloPara(rol)))
      .map((e) => ({
        etiqueta: e.etiqueta,
        href: e.href,
        activo: pathname.startsWith(e.href),
        contador: contadores[e.href],
      })),
  }));

  return (
    <div className={estilos.panel} data-tema={tema}>
      <title>Panel · Asociados</title>
      <meta name="robots" content="noindex" />
      <PanelInstalable />
      <header className={estilos.cabecera}>
        <a href="/" className={estilos.marca} aria-label="Ir al sitio público">
          <ImagenMarca archivo="logo.svg" alt="" className={estilos.logo} />
          <span>Panel</span>
        </a>
        <div className={estilos.usuario}>
          {sesion && (
            <p className={estilos.quien}>
              {sesion.usuario.nombre}
              <span>{ETIQUETA_ROL[sesion.usuario.rol]}</span>
            </p>
          )}
          <SelectorTema tema={tema} onAlternar={alternar} />
          <Boton
            variante="secundario"
            tamano="chico"
            onClick={() => salir.mutate()}
            disabled={salir.isPending}
          >
            Salir
          </Boton>
        </div>
      </header>
      <div className={estilos.cuerpo}>
        <BarraLateral grupos={grupos} />
        <main className={estilos.principal}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
