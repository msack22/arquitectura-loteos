import {
  calcularPresupuesto,
  ETIQUETA_ESTADO_VERSION,
  redondear,
  type Actualizacion,
  type CambioEstadoVersion,
  type ContenidoVersion,
  type EstadoVersion,
  type Moneda,
  type OrigenVersion,
  type TipoCambio,
  type Unidad,
  type VersionDetalle,
  type VersionResumen,
} from "@asociados/shared";
import { ErrorDeDominio } from "../../../compartido/errores.ts";

export interface ItemGuardado {
  ref: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: number;
  precio_materiales: number;
  precio_mano_obra: number;
}
export interface RubroGuardado {
  ref: string;
  nombre: string;
  items: ItemGuardado[];
}

export interface VersionGuardada {
  numero: number;
  /** Bloqueo optimista del borrador: sube con cada cambio. */
  revision: number;
  estado: EstadoVersion;
  moneda: Moneda;
  fecha: string;
  tipo_cambio: TipoCambio | null;
  gastos_generales_pct: number;
  iva_pct: number;
  notas: string | null;
  rubros: RubroGuardado[];
  origen: OrigenVersion | null;
  creada_por: string;
  creada_el: string;
  enviada_el: string | null;
  respondida_el: string | null;
  estado_nota: string | null;
  estado_por: string | null;
}

export interface PresupuestoGuardado {
  id: number;
  proyecto_id: number;
  titulo: string;
  creado_el: string;
  /** Por número, de la 1 en adelante. */
  versiones: VersionGuardada[];
}

/** Pone una referencia estable a cada rubro e ítem nuevo y reemplaza las repetidas. */
export function conReferencias(rubros: ContenidoVersion["rubros"], nuevaRef: () => string): RubroGuardado[] {
  const usadas = new Set<string>();
  const ref = (r: string | undefined) => {
    const elegida = r && !usadas.has(r) ? r : nuevaRef();
    usadas.add(elegida);
    return elegida;
  };
  return rubros.map((r) => ({
    ref: ref(r.ref),
    nombre: r.nombre,
    items: r.items.map((i) => ({ ...i, ref: ref(i.ref) })),
  }));
}

export function exigirBorrador(v: VersionGuardada): void {
  if (v.estado !== "borrador") {
    throw new ErrorDeDominio(
      "Esta versión ya se envió al cliente: para cambiarla, hacé una versión nueva.",
      "version_cerrada",
      409,
    );
  }
}

/** El ICC y el CAC miden costos en pesos: aplicarlos a precios en dólares daría un número sin sentido. */
export function validarActualizacion(moneda: Moneda, a: Actualizacion | null): void {
  if (a?.tipo === "indice" && moneda !== "ARS") {
    throw new ErrorDeDominio(
      "El ICC y el CAC miden costos en pesos: un presupuesto en dólares se actualiza por porcentaje.",
      "dato_invalido",
    );
  }
}

/** Copia una versión como borrador nuevo, con los precios multiplicados por el factor de la actualización. */
export function copiarVersion(
  base: VersionGuardada,
  datos: {
    numero: number;
    actualizacion: Actualizacion | null;
    factor: number;
    hoy: string;
    tipoCambio: TipoCambio | null;
    por: string;
    creadaEl: string;
  },
): VersionGuardada {
  const f = datos.factor;
  return {
    ...base,
    numero: datos.numero,
    revision: 1,
    estado: "borrador",
    fecha: datos.actualizacion ? datos.hoy : base.fecha,
    tipo_cambio: datos.tipoCambio ?? base.tipo_cambio,
    rubros: base.rubros.map((r) => ({
      ...r,
      items: r.items.map((i) => ({
        ...i,
        precio_materiales: redondear(i.precio_materiales * f),
        precio_mano_obra: redondear(i.precio_mano_obra * f),
      })),
    })),
    origen: {
      desde: base.numero,
      actualizacion: datos.actualizacion,
      factor: Math.round(f * 1_000_000) / 1_000_000,
    },
    creada_por: datos.por,
    creada_el: datos.creadaEl,
    enviada_el: null,
    respondida_el: null,
    estado_nota: null,
    estado_por: null,
  };
}

const TRANSICIONES: Record<EstadoVersion, readonly EstadoVersion[]> = {
  borrador: ["enviado"],
  enviado: ["aprobado", "rechazado", "borrador"],
  aprobado: [],
  rechazado: [],
};

/** State: borrador → enviado → aprobado | rechazado (y enviado → borrador si se mandó por error). */
export function cambiarEstado(
  v: VersionGuardada,
  cambio: Omit<CambioEstadoVersion, "revision">,
  hoy: string,
  por: string,
): VersionGuardada {
  if (!TRANSICIONES[v.estado].includes(cambio.estado)) {
    throw new ErrorDeDominio(
      `Una versión «${ETIQUETA_ESTADO_VERSION[v.estado]}» no puede pasar a «${ETIQUETA_ESTADO_VERSION[cambio.estado]}».`,
      "transicion_invalida",
    );
  }
  if (cambio.fecha > hoy) throw new ErrorDeDominio("La fecha no puede ser futura.", "dato_invalido");
  const base = { ...v, estado: cambio.estado, estado_nota: cambio.nota, estado_por: por };
  switch (cambio.estado) {
    case "enviado":
      if (v.rubros.every((r) => r.items.length === 0)) {
        throw new ErrorDeDominio("El presupuesto no tiene ítems.", "dato_invalido");
      }
      return { ...base, enviada_el: cambio.fecha };
    case "borrador":
      return { ...base, enviada_el: null, estado_nota: null, estado_por: null };
    default:
      if (cambio.fecha < v.enviada_el!) {
        throw new ErrorDeDominio("La respuesta no puede ser anterior al envío.", "dato_invalido");
      }
      return { ...base, respondida_el: cambio.fecha };
  }
}

export const calcular = (v: VersionGuardada) => calcularPresupuesto(v);

export function resumenVersion(v: VersionGuardada): VersionResumen {
  return {
    numero: v.numero,
    estado: v.estado,
    moneda: v.moneda,
    fecha: v.fecha,
    total: calcular(v).totales.total,
    creada_el: v.creada_el,
    enviada_el: v.enviada_el,
    respondida_el: v.respondida_el,
  };
}

export function detalleVersion(v: VersionGuardada): VersionDetalle {
  const { rubros, totales } = calcular(v);
  return {
    ...resumenVersion(v),
    revision: v.revision,
    tipo_cambio: v.tipo_cambio,
    gastos_generales_pct: v.gastos_generales_pct,
    iva_pct: v.iva_pct,
    notas: v.notas,
    rubros,
    totales,
    origen: v.origen,
    creada_por: v.creada_por,
    estado_nota: v.estado_nota,
    estado_por: v.estado_por,
  };
}
