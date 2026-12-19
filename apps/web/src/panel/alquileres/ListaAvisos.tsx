import type { AvisoAlquiler } from "@asociados/shared";
import { Link } from "react-router";
import { BotonEnlace } from "../../componentes/Boton";
import estilos from "../Panel.module.css";
import alq from "./Alquileres.module.css";
import { ETIQUETA_AVISO } from "./presentacion";

/** Los avisos de uno o de todos los contratos; en los ajustes calculados, el WhatsApp para el inquilino. */
export function ListaAvisos({ avisos, conInmueble }: { avisos: AvisoAlquiler[]; conInmueble: boolean }) {
  return (
    <ul className={alq.avisos}>
      {avisos.map((a) => (
        <li key={`${a.contrato_id}-${a.tipo}-${a.fecha}`} className={alq.aviso} data-tipo={a.tipo}>
          <span className={alq.tipo}>{ETIQUETA_AVISO[a.tipo]}</span>
          <p>
            {conInmueble && (
              <>
                <Link to={`/panel/alquileres/${a.contrato_id}`} className={estilos.enlace}>
                  {a.inmueble}
                </Link>
                {": "}
              </>
            )}
            {a.mensaje}
          </p>
          {a.tipo === "falta_indice" && (
            <Link to="/panel/indices" className={estilos.enlace}>
              Cargar índice
            </Link>
          )}
          {a.whatsapp && (
            <BotonEnlace
              href={a.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              variante="whatsapp"
              tamano="chico"
            >
              Avisar al inquilino
            </BotonEnlace>
          )}
        </li>
      ))}
    </ul>
  );
}
