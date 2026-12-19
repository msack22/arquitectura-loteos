import estilos from "./MarcaEstudio.module.css";

/**
 * Isotipo y nombre del estudio. El isotipo sale de /marca/iso-grey.svg (fuera de git) usado como máscara,
 * así toma el color del texto: gris oscuro en el encabezado, blanco en el pie.
 */
export function MarcaEstudio({ tono = "oscuro" }: { tono?: "oscuro" | "claro" }) {
  return (
    <span className={`${estilos.marca} ${estilos[tono]}`}>
      <span className={estilos.iso} aria-hidden="true" />
      <span className={estilos.nombre}>
        <span>Estudios</span>
        <span>Asociados</span>
      </span>
    </span>
  );
}
