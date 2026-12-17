import { textoDinero, type EventoLineaDeTiempo } from "@asociados/shared";
import type { FuenteLineaDeTiempo } from "../../proyectos/aplicacion/puertos.ts";
import { calcularTodos } from "../dominio/certificado.ts";
import { versionNumero } from "../dominio/referencia.ts";
import type { ConsultaPresupuestos, RepositorioCertificados } from "./puertos.ts";

/** Emisión y cobro de cada certificado de avance. */
export class FuenteCertificados implements FuenteLineaDeTiempo {
  constructor(
    private readonly presupuestos: ConsultaPresupuestos,
    private readonly certificados: RepositorioCertificados,
  ) {}

  async eventos(proyecto: Parameters<FuenteLineaDeTiempo["eventos"]>[0]): Promise<EventoLineaDeTiempo[]> {
    const presupuestos = await this.presupuestos.delProyecto(proyecto.proyecto.id);
    const porPresupuesto = await Promise.all(
      presupuestos.map(async (p) => {
        const certificados = await this.certificados.listar(p.id);
        const calculados = calcularTodos(certificados, p);
        return certificados.flatMap((c) => {
          const monto = textoDinero({
            monto: calculados.get(c.id)!.monto,
            moneda: versionNumero(p, c.version_numero).moneda,
          });
          const evento = (fecha: string, titulo: string): EventoLineaDeTiempo => ({
            fecha,
            tipo: "certificado",
            titulo,
            detalle: `${p.titulo} · ${monto}`,
            futuro: false,
            atrasado: false,
            hito_id: null,
          });
          const lista: EventoLineaDeTiempo[] = [];
          if (c.emitido_el) lista.push(evento(c.emitido_el, `Certificado de avance n.º ${c.numero} emitido`));
          if (c.cobrado_el) lista.push(evento(c.cobrado_el, `Certificado de avance n.º ${c.numero} cobrado`));
          return lista;
        });
      }),
    );
    return porPresupuesto.flat();
  }
}
