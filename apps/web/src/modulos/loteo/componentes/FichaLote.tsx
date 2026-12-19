import { linkWhatsApp, mensajeConsultaLote, type Lote } from "@asociados/shared";
import { Boton, BotonEnlace } from "../../../componentes/Boton";
import { ChipEstado } from "../../../componentes/ChipEstado";
import { formatearPrecio, formatearSuperficie } from "../formato";
import estilos from "./FichaLote.module.css";

interface Props {
  lote: Lote;
  nombreLoteo: string;
  whatsapp: string;
  /** Se llama al tocar "Consultar por WhatsApp" (registro de la consulta). */
  alConsultar?: () => void;
  /** Si está, ofrece "Ver desde el lote" (solo en el mapa 3D). */
  onVerDesdeLote?: () => void;
  onCerrar: () => void;
}

export function FichaLote({ lote, nombreLoteo, whatsapp, alConsultar, onVerDesdeLote, onCerrar }: Props) {
  const link = linkWhatsApp(whatsapp, mensajeConsultaLote(lote, nombreLoteo));
  return (
    <aside className={estilos.ficha} aria-labelledby="ficha-lote-titulo" aria-live="polite">
      <div className={estilos.cabecera}>
        <div>
          <p className={estilos.antetitulo}>Manzana {lote.manzana}</p>
          <h2 id="ficha-lote-titulo" className={estilos.titulo}>
            Lote {lote.lote}
          </h2>
        </div>
        <button
          type="button"
          className={estilos.cerrar}
          onClick={onCerrar}
          aria-label="Cerrar ficha del lote"
        >
          ×
        </button>
      </div>
      <ChipEstado estado={lote.estado} />
      <dl className={estilos.datos}>
        <dt>Identificación</dt>
        <dd>{lote.id}</dd>
        <dt>Superficie</dt>
        <dd>{formatearSuperficie(lote.superficie_m2)}</dd>
        <dt>Precio</dt>
        <dd>{lote.estado === "vendido" ? "—" : formatearPrecio(lote.precio_usd)}</dd>
      </dl>
      {link ? (
        <BotonEnlace
          variante="whatsapp"
          anchoCompleto
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          onClick={alConsultar}
        >
          Consultar por WhatsApp
        </BotonEnlace>
      ) : (
        <p className={estilos.aviso}>Escribinos por Instagram o Facebook para consultar por este lote.</p>
      )}
      {onVerDesdeLote && (
        <Boton variante="secundario" anchoCompleto onClick={onVerDesdeLote}>
          Ver desde el lote
        </Boton>
      )}
    </aside>
  );
}
