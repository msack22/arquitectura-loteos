import {
  ETIQUETA_ESTADO_CERTIFICADO,
  redondear,
  type CambioEstadoCertificado,
  type CertificadoRubro,
  type EstadoCertificado,
  type GuardarCertificado,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio } from "../../../compartido/errores.ts";
import {
  precioRubro,
  versionNumero,
  type PresupuestoReferencia,
  type VersionReferencia,
} from "./referencia.ts";

export interface AvanceGuardado {
  rubro_ref: string;
  /** Porcentaje acumulado del rubro hasta este certificado. */
  acumulado_pct: number;
}

export interface CertificadoGuardado {
  id: number;
  presupuesto_id: number;
  numero: number;
  version_numero: number;
  /** Bloqueo optimista: sube con cada cambio. */
  revision: number;
  estado: EstadoCertificado;
  fecha: string;
  avances: AvanceGuardado[];
  fotos: string[];
  nota: string | null;
  creado_por: string;
  creado_el: string;
  emitido_el: string | null;
  cobrado_el: string | null;
  estado_por: string | null;
}

export interface CertificadoCalculado {
  rubros: CertificadoRubro[];
  /** Lo que se cobra con este certificado. */
  monto: number;
  /** Lo certificado hasta este inclusive. */
  acumulado: number;
}

const porRef = (c: CertificadoGuardado | undefined) =>
  new Map((c?.avances ?? []).map((a) => [a.rubro_ref, a.acumulado_pct]));

/** El certificado anterior a uno (por número). Los certificados vienen ordenados por número. */
export const anteriorA = (certificados: CertificadoGuardado[], numero: number) =>
  certificados.filter((c) => c.numero < numero).at(-1);

export function nuevoCertificado(
  certificados: CertificadoGuardado[],
  presupuesto: PresupuestoReferencia,
  version: VersionReferencia,
  ctx: { hoy: string; por: string; ahora: string },
): Omit<CertificadoGuardado, "id"> {
  if (certificados.some((c) => c.estado === "borrador")) {
    throw conflicto("Ya hay un certificado en borrador: emitilo o borralo antes de hacer otro.");
  }
  const ultimo = certificados.at(-1);
  if (ultimo && versionNumero(presupuesto, ultimo.version_numero).moneda !== version.moneda) {
    throw new ErrorDeDominio(
      "La versión aprobada está en otra moneda que los certificados anteriores.",
      "dato_invalido",
    );
  }
  const previo = porRef(ultimo);
  return {
    presupuesto_id: presupuesto.id,
    numero: (ultimo?.numero ?? 0) + 1,
    version_numero: version.numero,
    revision: 1,
    estado: "borrador",
    fecha: ctx.hoy,
    avances: version.rubros.map((r) => ({ rubro_ref: r.ref, acumulado_pct: previo.get(r.ref) ?? 0 })),
    fotos: [],
    nota: null,
    creado_por: ctx.por,
    creado_el: ctx.ahora,
    emitido_el: null,
    cobrado_el: null,
    estado_por: null,
  };
}

function exigirBorrador(c: CertificadoGuardado) {
  if (c.estado !== "borrador") {
    throw new ErrorDeDominio(
      "Este certificado ya se emitió: para cambiarlo, volvelo a borrador.",
      "certificado_cerrado",
      409,
    );
  }
}

/** Guarda el borrador: ningún rubro puede retroceder respecto del certificado anterior. */
export function editarCertificado(
  c: CertificadoGuardado,
  entrada: Omit<GuardarCertificado, "revision">,
  ctx: { version: VersionReferencia; anterior: CertificadoGuardado | undefined; hoy: string },
): CertificadoGuardado {
  exigirBorrador(c);
  if (entrada.fecha > ctx.hoy) throw new ErrorDeDominio("La fecha no puede ser futura.", "dato_invalido");
  if (ctx.anterior && entrada.fecha < ctx.anterior.fecha) {
    throw new ErrorDeDominio(
      "La fecha no puede ser anterior a la del certificado anterior.",
      "dato_invalido",
    );
  }
  const previo = porRef(ctx.anterior);
  const pedidos = new Map(entrada.avances.map((a) => [a.rubro_ref, a.acumulado_pct]));
  for (const ref of pedidos.keys()) {
    if (!ctx.version.rubros.some((r) => r.ref === ref)) {
      throw new ErrorDeDominio("Ese rubro no está en la versión aprobada del presupuesto.", "dato_invalido");
    }
  }
  const avances = ctx.version.rubros.map((r) => {
    const antes = previo.get(r.ref) ?? 0;
    const pct = pedidos.get(r.ref) ?? antes;
    if (pct < antes) {
      throw new ErrorDeDominio(
        `El avance de «${r.nombre}» no puede ser menor que el del certificado anterior (${antes} %).`,
        "dato_invalido",
      );
    }
    return { rubro_ref: r.ref, acumulado_pct: pct };
  });
  return {
    ...c,
    revision: c.revision + 1,
    fecha: entrada.fecha,
    avances,
    fotos: [...new Set(entrada.fotos)],
    nota: entrada.nota,
  };
}

/** Los montos salen de la versión con la que se certifica (aprobada: ya no cambia) y del certificado anterior. */
export function calcularCertificado(
  c: CertificadoGuardado,
  version: VersionReferencia,
  anterior: CertificadoGuardado | undefined,
): CertificadoCalculado {
  const previo = porRef(anterior);
  const acumulados = porRef(c);
  const rubros = version.rubros.map((r) => {
    const precio = precioRubro(version, r);
    const anterior_pct = previo.get(r.ref) ?? 0;
    const acumulado_pct = acumulados.get(r.ref) ?? anterior_pct;
    const avance_pct = redondear(acumulado_pct - anterior_pct);
    return {
      ref: r.ref,
      nombre: r.nombre,
      precio,
      anterior_pct,
      acumulado_pct,
      avance_pct,
      monto: redondear((precio * avance_pct) / 100),
    };
  });
  return {
    rubros,
    monto: redondear(rubros.reduce((s, r) => s + r.monto, 0)),
    acumulado: redondear(rubros.reduce((s, r) => s + (r.precio * r.acumulado_pct) / 100, 0)),
  };
}

/** Cada certificado calculado con su versión y el anterior. */
export function calcularTodos(
  certificados: CertificadoGuardado[],
  presupuesto: PresupuestoReferencia,
): Map<number, CertificadoCalculado> {
  return new Map(
    certificados.map((c) => [
      c.id,
      calcularCertificado(c, versionNumero(presupuesto, c.version_numero), anteriorA(certificados, c.numero)),
    ]),
  );
}

const TRANSICIONES: Record<EstadoCertificado, readonly EstadoCertificado[]> = {
  borrador: ["emitido"],
  emitido: ["cobrado", "borrador"],
  cobrado: ["emitido"],
};

/**
 * State: borrador → emitido (queda fijo) → cobrado. Hacia atrás, un paso: deshacer el cobro, o volver a
 * borrador si es el último certificado (los siguientes parten de su avance).
 */
export function cambiarEstadoCertificado(
  c: CertificadoGuardado,
  cambio: Omit<CambioEstadoCertificado, "revision">,
  ctx: { hoy: string; por: string; esUltimo: boolean; monto: number },
): CertificadoGuardado {
  if (!TRANSICIONES[c.estado].includes(cambio.estado)) {
    throw new ErrorDeDominio(
      `Un certificado «${ETIQUETA_ESTADO_CERTIFICADO[c.estado]}» no puede pasar a «${ETIQUETA_ESTADO_CERTIFICADO[cambio.estado]}».`,
      "transicion_invalida",
    );
  }
  if (cambio.fecha > ctx.hoy) throw new ErrorDeDominio("La fecha no puede ser futura.", "dato_invalido");
  const base = { ...c, revision: c.revision + 1, estado: cambio.estado, estado_por: ctx.por };
  if (cambio.estado === "emitido" && c.estado === "borrador") {
    if (ctx.monto <= 0)
      throw new ErrorDeDominio("El certificado no tiene avance para cobrar.", "dato_invalido");
    if (cambio.fecha < c.fecha) {
      throw new ErrorDeDominio("No se puede emitir antes de la fecha del certificado.", "dato_invalido");
    }
    return { ...base, emitido_el: cambio.fecha };
  }
  if (cambio.estado === "emitido") return { ...base, cobrado_el: null };
  if (cambio.estado === "cobrado") {
    if (cambio.fecha < c.emitido_el!) {
      throw new ErrorDeDominio("El cobro no puede ser anterior a la emisión.", "dato_invalido");
    }
    return { ...base, cobrado_el: cambio.fecha };
  }
  if (!ctx.esUltimo) {
    throw new ErrorDeDominio(
      "Solo el último certificado puede volver a borrador: los siguientes parten de su avance.",
      "dato_invalido",
    );
  }
  return { ...base, emitido_el: null, estado_por: null };
}

export function exigirBorrable(c: CertificadoGuardado) {
  exigirBorrador(c);
}
