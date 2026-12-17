import { redondear, type Gasto, type TableroObra, type TableroRubro } from "@asociados/shared";
import { calcularTodos, type CertificadoGuardado } from "./certificado.ts";
import { presupuestadoRubro, versionAprobada, type PresupuestoReferencia } from "./referencia.ts";

const porcentaje = (parte: number, total: number) => (total > 0 ? redondear((parte / total) * 100) : null);

/**
 * Presupuestado contra real por rubro (contra la última versión aprobada) y el estado de los certificados.
 * Los gastos anulados se listan pero no suman.
 */
export function armarTablero(
  p: PresupuestoReferencia,
  gastos: Gasto[],
  certificados: CertificadoGuardado[],
): TableroObra {
  const version = versionAprobada(p);
  const calculados = calcularTodos(certificados, p);
  const resumenes = certificados.map((c) => ({
    id: c.id,
    numero: c.numero,
    estado: c.estado,
    fecha: c.fecha,
    moneda: p.versiones.find((v) => v.numero === c.version_numero)!.moneda,
    monto: calculados.get(c.id)!.monto,
    emitido_el: c.emitido_el,
    cobrado_el: c.cobrado_el,
  }));
  const cerrados = certificados.filter((c) => c.estado !== "borrador");
  const avance = new Map((cerrados.at(-1)?.avances ?? []).map((a) => [a.rubro_ref, a.acumulado_pct]));

  const vigentes = gastos.filter((g) => !g.anulado);
  const gastadoPorRubro = new Map<string | null, number>();
  for (const g of vigentes) {
    if (g.monto_presupuesto === null) continue;
    gastadoPorRubro.set(g.rubro_ref, (gastadoPorRubro.get(g.rubro_ref) ?? 0) + g.monto_presupuesto);
  }

  const fila = (ref: string, nombre: string, presupuestado: number): TableroRubro => {
    const gastado = redondear(gastadoPorRubro.get(ref) ?? 0);
    return {
      ref,
      nombre,
      presupuestado,
      gastado,
      desvio: redondear(gastado - presupuestado),
      consumido_pct: porcentaje(gastado, presupuestado),
      avance_pct: avance.get(ref) ?? 0,
    };
  };
  const rubros = (version?.rubros ?? []).map((r) => fila(r.ref, r.nombre, presupuestadoRubro(version!, r)));
  // Gastos de un rubro que la versión aprobada ya no tiene: se muestran igual, sin presupuesto.
  for (const g of vigentes) {
    if (g.rubro_ref && !rubros.some((r) => r.ref === g.rubro_ref)) {
      rubros.push(fila(g.rubro_ref, g.rubro ?? g.rubro_ref, 0));
    }
  }

  const sin_rubro = redondear(gastadoPorRubro.get(null) ?? 0);
  const presupuestado = redondear(rubros.reduce((s, r) => s + r.presupuestado, 0));
  const gastado = redondear(rubros.reduce((s, r) => s + r.gastado, 0) + sin_rubro);
  const suma = (estados: CertificadoGuardado["estado"][]) =>
    redondear(
      certificados
        .filter((c) => estados.includes(c.estado))
        .reduce((s, c) => s + calculados.get(c.id)!.monto, 0),
    );
  const certificado = suma(["emitido", "cobrado"]);
  const total_obra = version?.total ?? 0;

  return {
    presupuesto: { id: p.id, titulo: p.titulo, proyecto: { id: p.proyecto.id, nombre: p.proyecto.nombre } },
    version: version
      ? { numero: version.numero, moneda: version.moneda, fecha: version.fecha, total: version.total }
      : null,
    rubros,
    sin_rubro,
    sin_convertir: vigentes.filter((g) => g.monto_presupuesto === null).length,
    totales: {
      presupuestado,
      gastado,
      desvio: redondear(gastado - presupuestado),
      consumido_pct: porcentaje(gastado, presupuestado),
      total_obra,
      certificado,
      cobrado: suma(["cobrado"]),
      a_cobrar: suma(["emitido"]),
      falta_certificar: redondear(Math.max(0, total_obra - certificado)),
    },
    gastos: [...gastos].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id),
    certificados: resumenes.reverse(),
  };
}
