import { Foto } from "./Foto";

interface Props {
  /** Nombre del archivo en /marca (se baja con `npm run marca`). */
  archivo: string;
  alt: string;
  className?: string;
  prioridad?: boolean;
}

/** Foto o logo del sitio actual. Si todavía no se descargó, muestra un fondo neutro en su lugar. */
export function ImagenMarca({ archivo, ...resto }: Props) {
  return <Foto src={`/marca/${archivo}`} {...resto} />;
}
