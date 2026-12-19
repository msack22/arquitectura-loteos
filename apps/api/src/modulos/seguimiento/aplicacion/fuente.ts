import { nombreAsiento, type EventoLineaDeTiempo } from "@asociados/shared";
import { fechaEnArgentina } from "../../../compartido/reloj.ts";
import type { FuenteLineaDeTiempo } from "../../proyectos/aplicacion/puertos.ts";
import type { RepositorioLibroObra, RepositorioPendientes, RepositorioVisitas } from "./puertos.ts";

const evento = (
  e: Omit<EventoLineaDeTiempo, "futuro" | "atrasado" | "hito_id"> & Partial<EventoLineaDeTiempo>,
) => ({ futuro: false, atrasado: false, hito_id: null, ...e }) satisfies EventoLineaDeTiempo;

const resumen = (texto: string, largo = 140) =>
  texto.length > largo ? `${texto.slice(0, largo - 1).trimEnd()}…` : texto;

/** Visitas, asientos del libro de obra y pendientes (con vencimiento o ya hechos). */
export class FuenteSeguimiento implements FuenteLineaDeTiempo {
  constructor(
    private readonly visitas: RepositorioVisitas,
    private readonly libro: RepositorioLibroObra,
    private readonly pendientes: RepositorioPendientes,
  ) {}

  async eventos(
    proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0],
    hoy: string,
  ): Promise<EventoLineaDeTiempo[]> {
    const id = proyecto.proyecto.id;
    const [visitas, asientos, pendientes] = await Promise.all([
      this.visitas.listarDeProyecto(id),
      this.libro.listarDeProyecto(id),
      this.pendientes.listarDeProyecto(id),
    ]);
    const deVisitas = visitas.map((v) =>
      evento({
        fecha: v.fecha,
        tipo: "visita",
        titulo: `Visita de obra${v.fotos.length ? ` (${v.fotos.length} ${v.fotos.length === 1 ? "foto" : "fotos"})` : ""}`,
        detalle: `${resumen(v.observaciones)} · ${v.cargada_por}`,
      }),
    );
    const deAsientos = asientos.flatMap((a) => {
      const lista = [
        evento({
          fecha: a.fecha,
          tipo: "libro_obra",
          titulo: `${nombreAsiento(a)}: ${a.asunto}`,
          detalle: a.emitido_por,
        }),
      ];
      if (a.anulacion) {
        lista.push(
          evento({
            fecha: fechaEnArgentina(new Date(a.anulacion.el)),
            tipo: "libro_obra",
            titulo: `${nombreAsiento(a)} anulada`,
            detalle: a.anulacion.motivo,
          }),
        );
      }
      return lista;
    });
    const dePendientes = pendientes.flatMap((p) => {
      if (p.hecho) {
        return [
          evento({
            fecha: p.hecho.el,
            tipo: "pendiente",
            titulo: `Resuelto: ${p.texto}`,
            detalle: p.hecho.por,
          }),
        ];
      }
      if (!p.vence_el) return [];
      return [
        evento({
          fecha: p.vence_el,
          tipo: "pendiente",
          titulo: `Pendiente: ${p.texto}`,
          detalle: p.responsable,
          futuro: p.vence_el > hoy,
          atrasado: p.vence_el < hoy,
        }),
      ];
    });
    return [...deVisitas, ...deAsientos, ...dePendientes];
  }
}
