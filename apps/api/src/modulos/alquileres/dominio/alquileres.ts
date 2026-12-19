import {
  linkWhatsApp,
  mensajeAjusteAlquiler,
  sumarDias,
  sumarMeses,
  sumarMesesAPeriodo,
  type AvisoAlquiler,
  type CobroAlquiler,
  type Contrato,
  type DatosContrato,
  type DetalleContrato,
  type EstadoContrato,
  type MesAlquiler,
  type Moneda,
  type ResumenContrato,
  type TramoAlquiler,
} from "@asociados/shared";

/**
 * Cálculo de un contrato de alquiler: tramos entre ajustes, meses a cobrar y avisos. Funciones puras: reciben los
 * valores de los índices y la fecha de hoy, no leen nada por su cuenta.
 */

/** Valor de una serie en un mes, o undefined si todavía no se cargó. */
export type ValoresIndice = (serie: "ICL" | "IPC", periodo: string) => number | undefined;

/** Días antes de un ajuste y del fin del contrato en que aparece el aviso. */
export const DIAS_AVISO_AJUSTE = 30;
export const DIAS_AVISO_FIN = 90;

const MESES = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
export const nombreDelMes = (periodo: string) => MESES.format(new Date(`${periodo}-01T00:00:00Z`));
export const fechaLegible = (fecha: string) => fecha.split("-").reverse().join("/");
export function importe(monto: number, moneda: Moneda) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda,
    maximumFractionDigits: 0,
  }).format(monto);
}

/** Hasta qué día corre el contrato: el día anterior a la rescisión, o el fin pactado. */
export function ultimoDia(c: Pick<Contrato, "datos" | "rescision">): string {
  return c.rescision ? sumarDias(c.rescision.fecha, -1) : c.datos.fin_el;
}

export function estadoDelContrato(c: Pick<Contrato, "datos" | "rescision">, hoy: string): EstadoContrato {
  if (c.rescision && c.rescision.fecha <= hoy) return "rescindido";
  if (hoy < c.datos.inicio_el) return "por_empezar";
  if (hoy > ultimoDia(c)) return "terminado";
  return "vigente";
}

const frecuencia = (d: DatosContrato) => (d.ajuste.indice === "ninguno" ? null : d.ajuste.frecuencia_meses);

/**
 * Los tramos del contrato. El monto de cada ajuste es el del tramo anterior por el coeficiente, redondeado al peso.
 * Con ICL o IPC el coeficiente es valor(mes del ajuste − atraso) / valor(mes del ajuste anterior − atraso). Si falta
 * un valor, ese tramo y los que siguen quedan sin monto hasta que se cargue.
 */
export function calcularTramos(d: DatosContrato, hasta: string, valor: ValoresIndice): TramoAlquiler[] {
  const f = frecuencia(d);
  if (f === null) {
    return [
      {
        numero: 0,
        desde: d.inicio_el,
        hasta,
        monto: d.monto_inicial,
        coeficiente: null,
        indices: null,
        falta: null,
      },
    ];
  }
  const tramos: TramoAlquiler[] = [];
  for (let k = 0; ; k++) {
    const desde = sumarMeses(d.inicio_el, k * f);
    if (k > 0 && desde > hasta) break;
    const siguiente = sumarDias(sumarMeses(d.inicio_el, (k + 1) * f), -1);
    const fin = siguiente < hasta ? siguiente : hasta;
    if (k === 0) {
      tramos.push({
        numero: 0,
        desde,
        hasta: fin,
        monto: d.monto_inicial,
        coeficiente: null,
        indices: null,
        falta: null,
      });
      continue;
    }
    const anterior = tramos[k - 1]!;
    let coeficiente: number | null = null;
    let indices: TramoAlquiler["indices"] = null;
    let falta: TramoAlquiler["falta"] = null;
    if (d.ajuste.indice === "fijo") {
      coeficiente = 1 + d.ajuste.porcentaje / 100;
    } else if (d.ajuste.indice === "ICL" || d.ajuste.indice === "IPC") {
      const serie = d.ajuste.indice;
      const pDesde = sumarMesesAPeriodo(anterior.desde.slice(0, 7), -d.ajuste.atraso_meses);
      const pHasta = sumarMesesAPeriodo(desde.slice(0, 7), -d.ajuste.atraso_meses);
      const vDesde = valor(serie, pDesde);
      const vHasta = valor(serie, pHasta);
      if (vDesde === undefined) falta = { serie, periodo: pDesde };
      else if (vHasta === undefined) falta = { serie, periodo: pHasta };
      else {
        coeficiente = vHasta / vDesde;
        indices = { desde: { periodo: pDesde, valor: vDesde }, hasta: { periodo: pHasta, valor: vHasta } };
      }
    }
    const monto =
      anterior.monto === null || coeficiente === null ? null : Math.round(anterior.monto * coeficiente);
    tramos.push({ numero: k, desde, hasta: fin, monto, coeficiente, indices, falta });
  }
  return tramos;
}

/** Un mes de contrato por cada mes desde el inicio; vence el día de pago (nunca antes de que empiece ese mes). */
export function calcularMeses(
  d: DatosContrato,
  hasta: string,
  tramos: TramoAlquiler[],
  cobros: CobroAlquiler[],
  hoy: string,
): MesAlquiler[] {
  const f = frecuencia(d);
  const meses: MesAlquiler[] = [];
  for (let i = 0; ; i++) {
    const comienzo = sumarMeses(d.inicio_el, i);
    if (comienzo > hasta) break;
    const periodo = comienzo.slice(0, 7);
    const dia = `${periodo}-${String(d.dia_de_pago).padStart(2, "0")}`;
    const vence_el = dia < comienzo ? comienzo : dia;
    const monto = tramos[f === null ? 0 : Math.floor(i / f)]?.monto ?? null;
    const cobro = cobros.find((c) => c.periodo === periodo) ?? null;
    const estado = cobro
      ? "cobrado"
      : monto === null
        ? "sin_monto"
        : vence_el < hoy
          ? "atrasado"
          : "a_vencer";
    meses.push({ periodo, vence_el, monto, estado, cobro });
  }
  return meses;
}

const porcentaje = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1, signDisplay: "always" });

export function calcularAvisos(
  c: Contrato,
  estado: EstadoContrato,
  tramos: TramoAlquiler[],
  meses: MesAlquiler[],
  hoy: string,
): AvisoAlquiler[] {
  if (estado !== "vigente" && estado !== "por_empezar") return [];
  const d = c.datos;
  const base = { contrato_id: c.id, inmueble: d.inmueble, whatsapp: null };
  const avisos: AvisoAlquiler[] = [];
  const limite = sumarDias(hoy, DIAS_AVISO_AJUSTE);

  const faltante = tramos.find((t) => t.falta);
  if (faltante?.falta && faltante.desde <= limite) {
    avisos.push({
      ...base,
      tipo: "falta_indice",
      fecha: faltante.desde,
      mensaje:
        `Falta cargar el ${faltante.falta.serie} de ${nombreDelMes(faltante.falta.periodo)} para calcular el ` +
        `ajuste del ${fechaLegible(faltante.desde)}.`,
    });
  }

  for (const t of tramos) {
    if (t.numero === 0 || t.monto === null || t.desde < hoy || t.desde > limite) continue;
    const anterior = tramos[t.numero - 1]!.monto!;
    const indice = d.ajuste.indice === "fijo" ? `el ${d.ajuste.porcentaje} % pactado` : d.ajuste.indice;
    const telefono = d.locatario.telefono;
    avisos.push({
      ...base,
      tipo: "ajuste",
      fecha: t.desde,
      mensaje:
        `Desde el ${fechaLegible(t.desde)} el alquiler pasa de ${importe(anterior, d.moneda)} a ` +
        `${importe(t.monto, d.moneda)} (${porcentaje.format((t.monto / anterior - 1) * 100)} %).`,
      whatsapp: telefono
        ? linkWhatsApp(
            telefono,
            mensajeAjusteAlquiler({
              nombre: d.locatario.nombre,
              inmueble: d.inmueble,
              desde: t.desde,
              monto: importe(t.monto, d.moneda),
              indice,
            }),
          )
        : null,
    });
  }

  const atrasados = meses.filter((m) => m.estado === "atrasado");
  if (atrasados.length > 0) {
    const primero = atrasados[0]!;
    avisos.push({
      ...base,
      tipo: "cobro_atrasado",
      fecha: primero.vence_el,
      mensaje:
        atrasados.length === 1
          ? `No se registró el cobro de ${nombreDelMes(primero.periodo)} (vencía el ${fechaLegible(primero.vence_el)}).`
          : `Hay ${atrasados.length} meses sin cobro registrado; el primero vencía el ${fechaLegible(primero.vence_el)}.`,
    });
  }

  const fin = ultimoDia(c);
  if (estado === "vigente" && fin <= sumarDias(hoy, DIAS_AVISO_FIN)) {
    avisos.push({
      ...base,
      tipo: "vencimiento",
      fecha: fin,
      mensaje: `El contrato termina el ${fechaLegible(fin)}. Si se renueva, conviene hablarlo con tiempo.`,
    });
  }
  return avisos;
}

/** Todo lo que el panel muestra de un contrato. */
export function detalleDelContrato(
  c: Contrato,
  cobros: CobroAlquiler[],
  valor: ValoresIndice,
  hoy: string,
): DetalleContrato {
  const hasta = ultimoDia(c);
  const estado = estadoDelContrato(c, hoy);
  const tramos = calcularTramos(c.datos, hasta, valor);
  const meses = calcularMeses(c.datos, hasta, tramos, cobros, hoy);
  const actual =
    estado === "por_empezar"
      ? tramos[0]!
      : (tramos.find((t) => t.desde <= hoy && hoy <= t.hasta) ?? tramos[tramos.length - 1]!);
  const proximo =
    estado === "vigente" || estado === "por_empezar"
      ? (tramos.find((t) => t.numero > 0 && t.desde > hoy) ?? null)
      : null;
  return {
    contrato: c,
    estado,
    monto_actual: actual.monto,
    proximo_ajuste: proximo,
    tramos,
    meses,
    avisos: calcularAvisos(c, estado, tramos, meses, hoy),
  };
}

export function resumenDelContrato(d: DetalleContrato): ResumenContrato {
  const c = d.contrato;
  return {
    id: c.id,
    inmueble: c.datos.inmueble,
    locatario: c.datos.locatario.nombre,
    inicio_el: c.datos.inicio_el,
    fin_el: c.datos.fin_el,
    moneda: c.datos.moneda,
    indice: c.datos.ajuste.indice,
    estado: d.estado,
    monto_actual: d.monto_actual,
    proximo_ajuste_el: d.proximo_ajuste?.desde ?? null,
  };
}
