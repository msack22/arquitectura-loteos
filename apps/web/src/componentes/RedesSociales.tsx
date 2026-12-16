import { REDES, type Red } from "../datos/contacto";
import estilos from "./RedesSociales.module.css";

const ICONOS: Record<Red, React.ReactNode> = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="17.4" cy="6.6" r="1.3" fill="currentColor" />
    </>
  ),
  facebook: (
    <path
      fill="currentColor"
      d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H7.9v3h2.6V21h3Z"
    />
  ),
};

/** Enlaces a las redes del estudio. Abren en otra pestaña sin darle acceso a esta (noopener). */
export function RedesSociales({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Redes sociales" className={`${estilos.redes} ${className}`}>
      {REDES.map((r) => (
        <a
          key={r.red}
          href={r.url}
          target="_blank"
          rel="noopener noreferrer"
          className={estilos.enlace}
          aria-label={`${r.nombre} (se abre en otra pestaña)`}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
            {ICONOS[r.red]}
          </svg>
        </a>
      ))}
    </nav>
  );
}
