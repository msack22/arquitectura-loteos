import { useState } from "react";
import { ESTADOS_LOTE } from "@asociados/shared";
import { BarraLateral } from "../componentes/BarraLateral";
import { Boton } from "../componentes/Boton";
import { CampoSelect, CampoTexto } from "../componentes/Campo";
import { ChipEstado } from "../componentes/ChipEstado";
import { Pestanas } from "../componentes/Pestanas";
import { SelectorTema } from "../componentes/SelectorTema";
import { Tabla } from "../componentes/Tabla";
import { TarjetaPropiedad } from "../componentes/TarjetaPropiedad";
import { useTema } from "../hooks/useTema";
import estilos from "./Estilos.module.css";

const COLORES = [
  ["Marca", "#b30d09"],
  ["Marca oscuro", "#9b0b08"],
  ["Gris 800", "#3b3b3a"],
  ["Gris 600", "#6f6f6e"],
  ["Gris 200", "#e8e8e8"],
  ["Gris 100", "#f3f4f4"],
] as const;

const PESTANAS_PANEL = [
  { id: "linea", etiqueta: "Línea de tiempo" },
  { id: "presupuesto", etiqueta: "Presupuesto" },
  { id: "planos", etiqueta: "Planos" },
] as const;

export function Estilos() {
  const { tema, alternar } = useTema();
  const [pestana, setPestana] = useState<(typeof PESTANAS_PANEL)[number]["id"]>("linea");

  return (
    <div className={`contenedor ${estilos.pagina}`}>
      <h1>Sistema visual</h1>
      <p className={estilos.intro}>
        Componentes del sitio público y del panel. Esta página es solo para el equipo.
      </p>

      <section aria-labelledby="colores">
        <h2 id="colores">Colores de la marca</h2>
        <ul className={estilos.colores}>
          {COLORES.map(([nombre, hex]) => (
            <li key={hex} className={estilos.color}>
              <span className={estilos.muestra} style={{ background: hex }} />
              <strong>{nombre}</strong>
              <code>{hex}</code>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="botones">
        <h2 id="botones">Botones</h2>
        <div className={estilos.fila}>
          <Boton>Primario</Boton>
          <Boton variante="secundario">Secundario</Boton>
          <Boton variante="fantasma">Fantasma</Boton>
          <Boton variante="whatsapp">Consultar por WhatsApp</Boton>
          <Boton tamano="chico">Chico</Boton>
          <Boton disabled>Deshabilitado</Boton>
        </div>
      </section>

      <section aria-labelledby="campos">
        <h2 id="campos">Campos</h2>
        <div className={estilos.grilla}>
          <CampoTexto etiqueta="Email" type="email" placeholder="nombre@estudio.com" autoComplete="email" />
          <CampoTexto etiqueta="Precio (USD)" inputMode="numeric" ayuda="Sin puntos ni comas." />
          <CampoTexto
            etiqueta="Superficie"
            error="La superficie tiene que ser mayor a cero."
            defaultValue="0"
          />
          <CampoSelect etiqueta="Estado" defaultValue="disponible">
            {ESTADOS_LOTE.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </CampoSelect>
        </div>
      </section>

      <section aria-labelledby="tarjetas">
        <h2 id="tarjetas">Tarjetas y estados</h2>
        <div className={estilos.fila}>
          {ESTADOS_LOTE.map((e) => (
            <ChipEstado key={e} estado={e} />
          ))}
        </div>
        <div className={estilos.tarjetas}>
          <TarjetaPropiedad
            titulo="Propiedad de ejemplo"
            ubicacion="Gualeguaychú"
            operacion="Venta"
            estado="Reservado"
            precio="US$ 95.000"
            href="/estilos"
            foto={{ url: "/marca/venta-2.jpg", alt: "" }}
            datos={["62 m²", "1 dorm.", "1 baño"]}
          />
        </div>
      </section>

      <section aria-labelledby="panel">
        <div className={estilos.cabeceraPanel}>
          <h2 id="panel">Panel interno ({tema === "claro" ? "tema claro" : "tema oscuro"})</h2>
          <SelectorTema tema={tema} onAlternar={alternar} />
        </div>
        <div data-tema={tema} className={estilos.panel}>
          <BarraLateral
            grupos={[
              {
                titulo: "Arquitectura",
                enlaces: [
                  { etiqueta: "Proyectos", href: "#", activo: true },
                  { etiqueta: "Clientes", href: "#" },
                ],
              },
              {
                titulo: "Inmobiliaria",
                enlaces: [
                  { etiqueta: "Loteos y lotes", href: "#" },
                  { etiqueta: "Consultas", href: "#", contador: 4 },
                ],
              },
            ]}
          />
          <div className={estilos.panelContenido}>
            <Pestanas
              etiqueta="Secciones del proyecto"
              opciones={PESTANAS_PANEL}
              valor={pestana}
              onCambiar={setPestana}
            />
            <Tabla titulo="Lotes de ejemplo">
              <thead>
                <tr>
                  <th scope="col">Lote</th>
                  <th scope="col">Superficie</th>
                  <th scope="col">Precio USD</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {(["disponible", "reservado", "vendido"] as const).map((e, i) => (
                  <tr key={e}>
                    <th scope="row">A-{i + 1}</th>
                    <td>800 m²</td>
                    <td>18.500</td>
                    <td>
                      <ChipEstado estado={e} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
            <div className={estilos.fila}>
              <Boton>Guardar cambios</Boton>
              <Boton variante="secundario">Cancelar</Boton>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
