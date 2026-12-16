import {
  ETAPAS,
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ETAPA,
  type CambioEtapa,
  type Cobro,
  type CobroEntrada,
  type Dinero,
  type EstadoEtapa,
  type Etapa,
  type EtapaClave,
  type EtapaDetalle,
  type ProyectoEntrada,
  type Totales,
  textoDinero,
} from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";
import { calcularHonorario, redondear } from "./honorarios.ts";

export interface ProyectoGuardado extends ProyectoEntrada {
  id: number;
  version: number;
  creado_el: string;
}

/** Agregado: el proyecto con sus etapas y cobros. Las reglas de honorarios miran los tres juntos. */
export interface Agregado {
  proyecto: ProyectoGuardado;
  etapas: Etapa[];
  cobros: Cobro[];
}

export const etapasIniciales = (): Etapa[] =>
  ETAPAS.map((clave) => ({
    clave,
    estado: "pendiente",
    inicio_el: null,
    fin_previsto_el: null,
    fin_el: null,
    honorario: null,
  }));

const invalido = (mensaje: string) => new ErrorDeDominio(mensaje, "dato_invalido");

// ---------------------------------------------------------------------------
// Etapas: máquina de estados (State)

const TRANSICIONES: Record<EstadoEtapa, readonly EstadoEtapa[]> = {
  // Directo a terminada: al cargar un proyecto que ya venía avanzado.
  pendiente: ["en_curso", "terminada"],
  en_curso: ["pendiente", "terminada"],
  terminada: ["en_curso"], // reabrir; para volver a pendiente hay que reabrirla primero
};

const fechaCorta = (f: string) => f.split("-").reverse().join("/");

/**
 * Aplica un cambio a una etapa. Las fechas reales siguen al estado: al empezar se completa el inicio con hoy,
 * al terminar el fin, y volver a pendiente borra las dos. Las fechas reales no pueden ser futuras.
 */
export function aplicarCambioEtapa(etapa: Etapa, cambio: Omit<CambioEtapa, "version">, hoy: string): Etapa {
  const estado = cambio.estado ?? etapa.estado;
  if (estado !== etapa.estado && !TRANSICIONES[etapa.estado].includes(estado)) {
    throw new ErrorDeDominio(
      `Una etapa ${ETIQUETA_ESTADO_ETAPA[etapa.estado].toLowerCase()} no puede pasar a ${ETIQUETA_ESTADO_ETAPA[estado].toLowerCase()}.`,
      "transicion_invalida",
    );
  }
  const elegir = <K extends keyof Etapa>(campo: K): Etapa[K] =>
    cambio[campo as keyof typeof cambio] !== undefined
      ? (cambio[campo as keyof typeof cambio] as Etapa[K])
      : etapa[campo];

  let inicio = elegir("inicio_el");
  let fin = elegir("fin_el");
  if (estado === "pendiente") {
    inicio = null;
    fin = null;
  } else if (estado === "en_curso") {
    inicio ??= hoy;
    fin = null;
  } else {
    inicio ??= hoy;
    fin ??= hoy;
  }
  const previsto = elegir("fin_previsto_el");

  if (inicio && inicio > hoy) throw invalido("El inicio de la etapa no puede ser una fecha futura.");
  if (fin && fin > hoy) throw invalido("El fin de la etapa no puede ser una fecha futura.");
  if (inicio && fin && fin < inicio) throw invalido("El fin de la etapa no puede ser anterior a su inicio.");
  if (inicio && previsto && previsto < inicio) {
    throw invalido(`El fin previsto no puede ser anterior al inicio (${fechaCorta(inicio)}).`);
  }
  return {
    ...etapa,
    estado,
    inicio_el: inicio,
    fin_el: fin,
    fin_previsto_el: previsto,
    honorario: elegir("honorario"),
  };
}

/** La etapa en curso; si no hay, la primera pendiente; si están todas terminadas, ninguna. */
export function etapaActual(etapas: readonly Etapa[]): EtapaClave | null {
  return (
    (etapas.find((e) => e.estado === "en_curso") ?? etapas.find((e) => e.estado === "pendiente"))?.clave ??
    null
  );
}

export const estaAtrasada = (e: Etapa, hoy: string) =>
  e.estado !== "terminada" && e.fin_previsto_el !== null && e.fin_previsto_el < hoy;

// ---------------------------------------------------------------------------
// Honorarios y cobros

const cobradoDe = (cobros: readonly Cobro[], etapa: EtapaClave) =>
  redondear(cobros.filter((c) => c.etapa === etapa).reduce((s, c) => s + c.monto, 0));

/**
 * Lo ya cobrado limita los cambios de honorarios: una etapa con cobros necesita un honorario calculable, en la
 * misma moneda y no menor a lo cobrado. Vale al editar la etapa y al cambiar el honorario total del proyecto.
 */
export function validarHonorariosConCobros(
  etapas: readonly Etapa[],
  cobros: readonly Cobro[],
  base: { honorario_total: Dinero | null },
): void {
  for (const etapa of etapas) {
    const delaEtapa = cobros.filter((c) => c.etapa === etapa.clave);
    if (delaEtapa.length === 0) continue;
    const nombre = ETIQUETA_ETAPA[etapa.clave];
    const honorario = calcularHonorario(etapa.honorario, base);
    if (!honorario) {
      throw invalido(
        `${nombre} ya tiene cobros: necesita un honorario (y, si es un porcentaje, el total del proyecto).`,
      );
    }
    if (delaEtapa.some((c) => c.moneda !== honorario.moneda)) {
      throw invalido(
        `${nombre} tiene cobros en otra moneda: el honorario tiene que seguir en ${delaEtapa[0]!.moneda}.`,
      );
    }
    const cobrado = cobradoDe(cobros, etapa.clave);
    if (honorario.monto < cobrado) {
      throw invalido(
        `${nombre}: ya se cobraron ${textoDinero({ monto: cobrado, moneda: honorario.moneda })}; el honorario no puede ser menor.`,
      );
    }
  }
}

/** Un cobro tiene que entrar en el saldo de su etapa y en la moneda del honorario. */
export function validarCobro(agregado: Agregado, cobro: Omit<CobroEntrada, "version">, hoy: string): void {
  if (cobro.fecha > hoy) throw invalido("La fecha del cobro no puede ser futura.");
  const etapa = agregado.etapas.find((e) => e.clave === cobro.etapa)!;
  const nombre = ETIQUETA_ETAPA[etapa.clave];
  const honorario = calcularHonorario(etapa.honorario, agregado.proyecto);
  if (!honorario) throw invalido(`Definí el honorario de ${nombre} antes de registrar cobros.`);
  if (honorario.moneda !== cobro.moneda) {
    throw invalido(
      `El honorario de ${nombre} está en ${honorario.moneda}: el cobro tiene que ir en la misma moneda.`,
    );
  }
  const saldo = redondear(honorario.monto - cobradoDe(agregado.cobros, etapa.clave));
  if (cobro.monto > saldo + 0.001) {
    throw invalido(
      `El cobro supera el saldo de ${nombre} (${textoDinero({ monto: Math.max(saldo, 0), moneda: honorario.moneda })}).`,
    );
  }
}

function sumar(totales: Totales, d: Dinero | null) {
  if (!d) return;
  totales[d.moneda] = redondear((totales[d.moneda] ?? 0) + d.monto);
}

/** Etapas con su honorario calculado, lo cobrado y el saldo; y los totales por moneda. */
export function resumirHonorarios(agregado: Agregado, hoy: string) {
  const totales = { honorarios: {} as Totales, cobrado: {} as Totales, saldo: {} as Totales };
  const etapas: EtapaDetalle[] = agregado.etapas.map((e) => {
    const calculado = calcularHonorario(e.honorario, agregado.proyecto);
    const cobrado = cobradoDe(agregado.cobros, e.clave);
    const saldo = calculado ? redondear(calculado.monto - cobrado) : null;
    sumar(totales.honorarios, calculado);
    if (calculado && saldo !== null) sumar(totales.saldo, { monto: saldo, moneda: calculado.moneda });
    return { ...e, honorario_calculado: calculado, cobrado, saldo, atrasada: estaAtrasada(e, hoy) };
  });
  for (const c of agregado.cobros) sumar(totales.cobrado, c);
  return { etapas, totales };
}
