import { Link } from "react-router";
import { REDES } from "../datos/contacto";
import { useConfiguracion } from "../datos/configuracion";
import { PAGINAS, SECCIONES } from "./Encabezado";
import { MarcaEstudio } from "./MarcaEstudio";
import estilos from "./PiePagina.module.css";

const NAVEGACION = [...SECCIONES.filter((s) => s.ruta !== "/#contacto"), ...PAGINAS.slice(0, 3)];

export function PiePagina() {
  const config = useConfiguracion();
  const telefono = config?.telefono ?? "";
  const email = config?.email.includes("@") ? config.email : "";
  return (
    <footer className={estilos.pie}>
      <div className={`contenedor ${estilos.grilla}`}>
        <div className={estilos.identidad}>
          <MarcaEstudio tono="claro" />
          <p>
            Arquitectura · Inmobiliaria · Desarrollos
            <br />
            Gualeguaychú, Entre Ríos, Argentina.
          </p>
        </div>
        <nav aria-labelledby="pie-navegacion">
          <h2 id="pie-navegacion" className={estilos.titulo}>
            Navegación
          </h2>
          <ul className={estilos.lista}>
            {NAVEGACION.map((s) => (
              <li key={s.ruta}>
                <Link to={s.ruta}>{s.etiqueta}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <h2 className={estilos.titulo}>Contacto</h2>
          <ul className={estilos.lista}>
            {email && (
              <li>
                <a href={`mailto:${email}`}>{email}</a>
              </li>
            )}
            {telefono && (
              <li>
                <a href={`tel:${telefono.replace(/[^\d+]/g, "")}`}>{telefono}</a>
              </li>
            )}
            {config?.direccion && <li>{config.direccion}</li>}
            {REDES.map((r) => (
              <li key={r.red}>
                <a href={r.url} target="_blank" rel="noopener noreferrer">
                  {r.nombre}
                  <span className="solo-lectores"> (se abre en otra pestaña)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="contenedor">
        <div className={estilos.base}>
          <span>© {new Date().getFullYear()} Estudios Asociados</span>
          <span>Diseño con identidad</span>
        </div>
      </div>
    </footer>
  );
}
