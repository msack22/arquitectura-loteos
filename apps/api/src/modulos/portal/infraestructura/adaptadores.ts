import { redondear } from "@asociados/shared";
import { fechaEnArgentina, type Reloj } from "../../../compartido/reloj.ts";
import type { ConsultaPresupuestos, RepositorioCertificados } from "../../obra/aplicacion/puertos.ts";
import { calcularTodos } from "../../obra/dominio/certificado.ts";
import { versionNumero } from "../../obra/dominio/referencia.ts";
import type { LectorProyectos } from "../../proyectos/aplicacion/puertos.ts";
import { etapaActual, resumirHonorarios } from "../../proyectos/dominio/proyecto.ts";
import type { RepositorioVisitas } from "../../seguimiento/aplicacion/puertos.ts";
import type {
  AvanceDeProyectos,
  CertificadosParaElCliente,
  VisitasParaElCliente,
} from "../aplicacion/puertos.ts";

/**
 * Adaptadores hacia los otros módulos: eligen qué se muestra al cliente. Lo interno (notas del proyecto,
 * quién cargó cada cosa, visitas solo para el estudio, borradores) no sale de acá.
 */
export function avanceDeProyectos(
  proyectos: LectorProyectos,
  datos: { datos(id: number): Promise<{ cliente: string; ubicacion: string } | null> },
  reloj: Reloj,
): AvanceDeProyectos {
  return {
    async avance(id) {
      const [a, d] = await Promise.all([proyectos.obtener(id), datos.datos(id)]);
      if (!a || !d) return null;
      const p = a.proyecto;
      const { totales } = resumirHonorarios(a, fechaEnArgentina(reloj.ahora()));
      return {
        proyecto: {
          nombre: p.nombre,
          cliente: d.cliente,
          ubicacion: d.ubicacion,
          tipo_obra: p.tipo_obra,
          estado: p.estado,
          etapa_actual: etapaActual(a.etapas),
        },
        etapas: a.etapas.map((e) => ({
          clave: e.clave,
          estado: e.estado,
          inicio_el: e.inicio_el,
          fin_previsto_el: e.fin_previsto_el,
          fin_el: e.fin_el,
        })),
        pagos: [...a.cobros]
          .sort((x, y) => y.fecha.localeCompare(x.fecha) || y.id - x.id)
          .map((c) => ({ fecha: c.fecha, etapa: c.etapa, monto: c.monto, moneda: c.moneda })),
        totales,
      };
    },
  };
}

export function certificadosParaElCliente(
  presupuestos: ConsultaPresupuestos,
  certificados: RepositorioCertificados,
): CertificadosParaElCliente {
  return {
    async emitidos(proyectoId) {
      const porPresupuesto = await Promise.all(
        (await presupuestos.delProyecto(proyectoId)).map(async (p) => {
          const lista = await certificados.listar(p.id);
          const calculados = calcularTodos(lista, p);
          return lista
            .filter((c) => c.estado !== "borrador")
            .map((c) => {
              const v = versionNumero(p, c.version_numero);
              const calculado = calculados.get(c.id)!;
              return {
                presupuesto: p.titulo,
                numero: c.numero,
                fecha: c.fecha,
                estado: c.estado === "cobrado" ? ("cobrado" as const) : ("emitido" as const),
                moneda: v.moneda,
                monto: calculado.monto,
                avance_pct: v.total > 0 ? redondear((calculado.acumulado / v.total) * 100) : 0,
              };
            });
        }),
      );
      return porPresupuesto.flat().sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero - a.numero);
    },
  };
}

export function visitasParaElCliente(visitas: RepositorioVisitas): VisitasParaElCliente {
  return {
    async visibles(proyectoId) {
      return (await visitas.listarDeProyecto(proyectoId))
        .filter((v) => v.visible_cliente)
        .map((v) => ({ id: v.id, fecha: v.fecha, observaciones: v.observaciones, fotos: v.fotos }));
    },
  };
}
