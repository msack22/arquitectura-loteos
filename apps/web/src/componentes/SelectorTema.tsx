import type { Tema } from "../hooks/useTema";
import estilos from "./SelectorTema.module.css";

export function SelectorTema({ tema, onAlternar }: { tema: Tema; onAlternar: () => void }) {
  const oscuro = tema === "oscuro";
  return (
    <button type="button" className={estilos.selector} aria-pressed={oscuro} onClick={onAlternar}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        {oscuro ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
      Tema oscuro
    </button>
  );
}
