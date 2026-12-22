import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  ListaPropiedadesSchema,
  LoteoGeoJSONSchema,
  type EtapaClave,
  type GuardarTramite as DatosTramite,
  type Tramite,
  sumarMeses,
  sumarMesesAPeriodo,
  type DatosContrato,
  type UsuarioSesion,
} from "@asociados/shared";
import PDFDocument from "pdfkit";
import { sumarDias } from "./compartido/reloj.ts";
import type { SubirPlanoPdf } from "./modulos/archivos/aplicacion/archivosDeObra.ts";
import type {
  CambiarEstadoVersionPlano,
  CrearPlano,
  SubirVersionPlano,
} from "./modulos/planos/aplicacion/casosDeUso.ts";
import type {
  CambiarEstadoTramite,
  CargarPlantillasIniciales,
  CrearTramite,
  GuardarTramite,
} from "./modulos/tramites/aplicacion/casosDeUso.ts";
import type { GuardarContacto } from "./modulos/contactos/aplicacion/casosDeUso.ts";
import type {
  CrearPendiente,
  EmitirAsiento,
  MarcarPendiente,
  RegistrarVisita,
} from "./modulos/seguimiento/aplicacion/casosDeUso.ts";
import type { Almacenamiento } from "./modulos/archivos/aplicacion/subirFoto.ts";
import type { GuardarPresentacionLoteo, ImportarPlano } from "./modulos/loteos/aplicacion/casosDeUso.ts";
import type { RepositorioPropiedades } from "./modulos/propiedades/aplicacion/puertos.ts";
import type {
  AgregarHito,
  CambiarEtapa,
  CrearProyecto,
  RegistrarCobro,
} from "./modulos/proyectos/aplicacion/casosDeUso.ts";
import type { RepositorioIndices } from "./modulos/indices/aplicacion/puertos.ts";
import type { CrearContrato, RegistrarCobroAlquiler } from "./modulos/alquileres/aplicacion/casosDeUso.ts";
import type {
  CambiarEstadoVersion,
  CrearPresupuesto,
  CrearVersion,
  GuardarVersion,
  VerVersion,
} from "./modulos/presupuestos/aplicacion/casosDeUso.ts";
import type {
  CambiarEstadoCertificado,
  CrearCertificado,
  GuardarCertificado,
  RegistrarGasto,
  VerTablero,
} from "./modulos/obra/aplicacion/casosDeUso.ts";

/** Datos inventados del repo (apps/api/datos-ejemplo): sirven para desarrollo y para la copia de prueba. */
export const CARPETA_EJEMPLOS = join(import.meta.dirname, "..", "datos-ejemplo");

const SISTEMA: UsuarioSesion = { id: 1, nombre: "Datos de ejemplo", rol: "admin" };

/** Para el video de entrada de ejemplo: dónde se guardan los videos y cómo se elige la presentación. */
export interface VideosEjemplo {
  almacenamiento: Almacenamiento;
  presentacion: GuardarPresentacionLoteo;
}

/** Nombre fijo por loteo (con forma de uuid, como los que genera el panel): así no se duplica en cada arranque. */
export const nombreVideoEjemplo = (id: number) =>
  `00000000-0000-4000-8000-${String(id).padStart(12, "0")}.webm`;

/**
 * Carga las propiedades en orden de id (así conservan su número en una base vacía), el plano de cada
 * loteo que tenga `loteos/<id>.geojson` y, si hay `videos/<id>.webm`, lo deja como video de entrada.
 */
export async function cargarDatosEjemplo(
  propiedades: RepositorioPropiedades,
  importar: ImportarPlano,
  videos?: VideosEjemplo,
) {
  const lista = ListaPropiedadesSchema.parse(
    JSON.parse(await readFile(join(CARPETA_EJEMPLOS, "propiedades.json"), "utf8")),
  ).sort((a, b) => a.id - b.id);
  for (const { id, ...datos } of lista) {
    const creada = await propiedades.crear(datos);
    if (creada.id !== id) throw new Error("Los datos de ejemplo se cargan solo en una base vacía.");
    if (datos.operacion !== "loteo") continue;
    const archivo = await readFile(join(CARPETA_EJEMPLOS, "loteos", `${id}.geojson`), "utf8").catch(
      () => null,
    );
    if (!archivo) continue;
    await importar.ejecutar(SISTEMA, id, LoteoGeoJSONSchema.parse(JSON.parse(archivo)));
    if (videos) await cargarVideoEjemplo(id, videos);
  }
  return lista.length;
}

/** Video de muestra hecho con las fotos 360° CC0 del ejemplo (ver datos-ejemplo/videos/CREDITOS.md). */
async function cargarVideoEjemplo(id: number, { almacenamiento, presentacion }: VideosEjemplo) {
  const bytes = await readFile(join(CARPETA_EJEMPLOS, "videos", `${id}.webm`)).catch(() => null);
  if (!bytes) return;
  const nombre = nombreVideoEjemplo(id);
  if (!(await almacenamiento.existe(nombre))) await almacenamiento.guardar(nombre, bytes);
  await presentacion.ejecutar(SISTEMA, id, { modo: "video_y_mapa", video: `/api/archivos/videos/${nombre}` });
}

/**
 * Un proyecto inventado para ver el módulo de arquitectura funcionando sin base. El cliente es ficticio y no
 * tiene teléfono ni email: en el repo no hay datos de personas reales.
 */
export async function cargarProyectoEjemplo(
  proyectos: {
    crear: CrearProyecto;
    cambiarEtapa: CambiarEtapa;
    registrarCobro: RegistrarCobro;
    agregarHito: AgregarHito;
  },
  guardarContacto: GuardarContacto,
  hoy: string,
) {
  const dia = (n: number) => sumarDias(hoy, n);
  const cliente = await guardarContacto.ejecutar(SISTEMA, null, {
    tipo: "cliente",
    nombre: "Cliente de ejemplo",
    telefono: null,
    email: null,
    cuit: null,
    notas: "Contacto inventado para la demo.",
  });
  let p = await proyectos.crear.ejecutar(SISTEMA, {
    nombre: "Vivienda en Altos del Río",
    cliente_id: cliente.id,
    ubicacion: { tipo: "lote", propiedad_id: 1, lote_id: "M1-L05" },
    tipo_obra: "vivienda",
    superficie_m2: 140,
    estado: "activo",
    honorario_total: { monto: 12000, moneda: "USD" },
    notas: null,
  });
  const etapa = async (clave: EtapaClave, cambio: Record<string, unknown>) => {
    p = await proyectos.cambiarEtapa.ejecutar(SISTEMA, p.id, clave, { version: p.version, ...cambio });
  };
  await etapa("croquis", {
    estado: "terminada",
    inicio_el: dia(-75),
    fin_el: dia(-50),
    honorario: { tipo: "porcentaje", porcentaje: 10 },
  });
  await etapa("anteproyecto", {
    estado: "en_curso",
    inicio_el: dia(-48),
    fin_previsto_el: dia(12),
    honorario: { tipo: "porcentaje", porcentaje: 20 },
  });
  await etapa("documentacion", {
    fin_previsto_el: dia(60),
    honorario: { tipo: "porcentaje", porcentaje: 35 },
  });
  await etapa("direccion_obra", { honorario: { tipo: "porcentaje", porcentaje: 35 } });
  for (const [clave, monto, fecha] of [
    ["croquis", 1200, dia(-49)],
    ["anteproyecto", 1000, dia(-40)],
  ] as const) {
    p = await proyectos.registrarCobro.ejecutar(SISTEMA, p.id, {
      version: p.version,
      etapa: clave,
      fecha,
      monto,
      moneda: "USD",
      medio: "transferencia",
      nota: null,
    });
  }
  await proyectos.agregarHito.ejecutar(SISTEMA, p.id, {
    fecha: dia(-70),
    titulo: "Primera reunión en el terreno",
    detalle: "Programa de necesidades: 3 dormitorios, galería y quincho.",
  });
  await proyectos.agregarHito.ejecutar(SISTEMA, p.id, {
    fecha: dia(5),
    titulo: "Presentación del anteproyecto al cliente",
    detalle: null,
  });
}

/** AAAA-MM del mes que está `n` meses antes o después del de `hoy`. */
function mes(hoy: string, n: number) {
  const d = new Date(`${hoy.slice(0, 7)}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/**
 * Un presupuesto inventado para el proyecto de ejemplo: la versión 1 enviada al cliente y una versión 2 con los
 * precios actualizados por el ICC. Los valores del índice y del tipo de cambio son inventados (no son los del
 * INDEC ni los del mercado): en el panel se cargan los reales.
 */
export async function cargarPresupuestoEjemplo(
  indices: RepositorioIndices,
  presupuestos: {
    crear: CrearPresupuesto;
    verVersion: VerVersion;
    guardarVersion: GuardarVersion;
    cambiarEstado: CambiarEstadoVersion;
    crearVersion: CrearVersion;
  },
  hoy: string,
) {
  for (const [n, valor] of [
    [-3, 100],
    [-2, 102.4],
    [-1, 104.9],
  ] as const) {
    await indices.guardarValor({ serie: "ICC", periodo: mes(hoy, n), valor }, SISTEMA.nombre);
  }
  await indices.guardarTipoCambio({ fecha: sumarDias(hoy, -30), ars_por_usd: 1000 }, SISTEMA.nombre);

  const p = await presupuestos.crear.ejecutar(SISTEMA, 1, {
    titulo: "Obra de la vivienda",
    moneda: "ARS",
    plantilla: "vivienda",
  });
  const v1 = await presupuestos.verVersion.ejecutar(SISTEMA, p.id, 1);
  const cantidad = { m2: 140, m3: 12, ml: 40, u: 10, kg: 100, gl: 1, h: 20 } as const;
  const guardada = await presupuestos.guardarVersion.ejecutar(SISTEMA, p.id, 1, {
    revision: v1.revision,
    moneda: "ARS",
    fecha: sumarDias(hoy, -30),
    tipo_cambio: { fecha: sumarDias(hoy, -30), ars_por_usd: 1000 },
    gastos_generales_pct: 15,
    iva_pct: 0,
    notas: "Presupuesto de ejemplo con precios inventados.",
    rubros: v1.rubros.map((r, ir) => ({
      ref: r.ref,
      nombre: r.nombre,
      items: r.items.map((i, ii) => ({
        ref: i.ref,
        descripcion: i.descripcion,
        unidad: i.unidad,
        cantidad: cantidad[i.unidad],
        precio_materiales: i.unidad === "gl" ? 900_000 : 6_000 + 1_500 * ((ir + ii) % 5),
        precio_mano_obra: i.unidad === "gl" ? 600_000 : 4_000 + 1_000 * ((ir * 2 + ii) % 4),
      })),
    })),
  });
  await presupuestos.cambiarEstado.ejecutar(SISTEMA, p.id, 1, {
    revision: guardada.revision,
    estado: "enviado",
    fecha: sumarDias(hoy, -25),
    nota: null,
  });
  await presupuestos.crearVersion.ejecutar(SISTEMA, p.id, {
    desde: 1,
    actualizacion: { tipo: "indice", serie: "ICC", desde: mes(hoy, -2), hasta: mes(hoy, -1) },
  });
}

/**
 * La obra del presupuesto de ejemplo: el cliente aprueba la versión 1, se cargan gastos (con un proveedor
 * inventado) y dos certificados de avance, el primero cobrado. Todo inventado.
 */
export async function cargarObraEjemplo(
  casos: {
    cambiarEstado: CambiarEstadoVersion;
    verVersion: VerVersion;
    guardarContacto: GuardarContacto;
    tablero: VerTablero;
    registrarGasto: RegistrarGasto;
    crearCertificado: CrearCertificado;
    guardarCertificado: GuardarCertificado;
    cambiarEstadoCertificado: CambiarEstadoCertificado;
  },
  hoy: string,
) {
  const presupuestoId = 1;
  const v1 = await casos.verVersion.ejecutar(SISTEMA, presupuestoId, 1);
  await casos.cambiarEstado.ejecutar(SISTEMA, presupuestoId, 1, {
    revision: v1.revision,
    estado: "aprobado",
    fecha: sumarDias(hoy, -20),
    nota: "Aprobado en el estudio (ejemplo).",
  });
  const proveedor = await casos.guardarContacto.ejecutar(SISTEMA, null, {
    tipo: "proveedor",
    nombre: "Corralón de ejemplo",
    telefono: null,
    email: null,
    cuit: null,
    notas: "Contacto inventado para los datos de ejemplo.",
  });
  const rubro = (nombre: string) => v1.rubros.find((r) => r.nombre === nombre)!;
  const gastos: [number, string | null, string, number][] = [
    [-18, "Trabajos preliminares", "Obrador y cerco", 950_000],
    [-15, "Movimiento de suelos", "Excavación de bases", 380_000],
    [-12, "Fundaciones", "Hormigón y hierro para bases", 470_000],
    [-6, "Mampostería", "Ladrillos y cemento", 2_100_000],
    [-4, null, "Flete de materiales", 180_000],
  ];
  for (const [d, nombre, descripcion, monto] of gastos) {
    await casos.registrarGasto.ejecutar(SISTEMA, presupuestoId, {
      fecha: sumarDias(hoy, d),
      rubro_ref: nombre ? rubro(nombre).ref : null,
      proveedor_id: nombre === "Fundaciones" || nombre === "Mampostería" ? proveedor.id : null,
      descripcion,
      moneda: "ARS",
      monto,
      comprobante: null,
    });
  }

  const certificar = async (fecha: string, avances: [string, number][], cobrado: string | null) => {
    const c = await casos.crearCertificado.ejecutar(SISTEMA, presupuestoId);
    const guardado = await casos.guardarCertificado.ejecutar(SISTEMA, c.id, {
      revision: c.revision,
      fecha,
      avances: avances.map(([nombre, acumulado_pct]) => ({ rubro_ref: rubro(nombre).ref, acumulado_pct })),
      fotos: [],
      nota: null,
    });
    const emitido = await casos.cambiarEstadoCertificado.ejecutar(SISTEMA, c.id, {
      revision: guardado.revision,
      estado: "emitido",
      fecha,
    });
    if (cobrado) {
      await casos.cambiarEstadoCertificado.ejecutar(SISTEMA, c.id, {
        revision: emitido.revision,
        estado: "cobrado",
        fecha: cobrado,
      });
    }
  };
  await certificar(
    sumarDias(hoy, -10),
    [
      ["Trabajos preliminares", 100],
      ["Movimiento de suelos", 100],
      ["Fundaciones", 60],
    ],
    sumarDias(hoy, -7),
  );
  await certificar(
    sumarDias(hoy, -2),
    [
      ["Fundaciones", 100],
      ["Mampostería", 30],
    ],
    null,
  );
}

/**
 * Un plano inventado (dos hojas A3 apaisadas): alcanza para probar el visor. No es un proyecto real del estudio.
 * `variante` 2 agrega un local, para que las versiones se distingan.
 */
export function planoDeEjemplo(titulo: string, variante: 1 | 2): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A3", layout: "landscape", margin: 40, info: { Title: titulo } });
  const partes: Buffer[] = [];
  doc.on("data", (b: Buffer) => partes.push(b));
  const listo = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(partes))));
  const rotulo = (hoja: string) => {
    doc.lineWidth(1).rect(870, 680, 280, 100).stroke("#3b3b3a");
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#b30d09").text("ASOCIADOS", 885, 692);
    doc.font("Helvetica").fontSize(10).fillColor("#3b3b3a").text(`${titulo} · ${hoja}`, 885, 712);
    doc
      .fontSize(8)
      .fillColor("#6f6f6e")
      .text(`Versión ${variante} · Plano de ejemplo, no es un proyecto real`, 885, 732);
  };
  const local = (x: number, y: number, w: number, h: number, nombre: string) => {
    doc.lineWidth(6).rect(x, y, w, h).stroke("#3b3b3a");
    doc
      .font("Helvetica")
      .fontSize(14)
      .fillColor("#3b3b3a")
      .text(nombre, x, y + h / 2 - 8, { width: w, align: "center" });
  };
  local(120, 120, 320, 240, "Estar - comedor");
  local(440, 120, 200, 240, "Cocina");
  local(120, 360, 240, 200, "Dormitorio 1");
  local(360, 360, 140, 200, "Baño");
  if (variante === 2) local(640, 120, 220, 240, "Quincho");
  rotulo("Planta baja");
  doc.addPage();
  doc.lineWidth(4).moveTo(120, 560).lineTo(860, 560).stroke("#3b3b3a");
  doc.lineWidth(3).rect(160, 300, 560, 260).stroke("#3b3b3a");
  doc.moveTo(140, 300).lineTo(440, 160).lineTo(740, 300).stroke("#3b3b3a");
  doc.font("Helvetica").fontSize(14).fillColor("#3b3b3a").text("Corte A-A", 160, 590);
  rotulo("Corte");
  doc.end();
  return listo;
}

/** Trámites de Gualeguaychú y dos planos para el proyecto de ejemplo (todo inventado). */
export async function cargarTramitesYPlanosEjemplo(
  casos: {
    cargarIniciales: CargarPlantillasIniciales;
    crearTramite: CrearTramite;
    guardarTramite: GuardarTramite;
    cambiarEstadoTramite: CambiarEstadoTramite;
    subirPlano: SubirPlanoPdf;
    crearPlano: CrearPlano;
    subirVersion: SubirVersionPlano;
    cambiarEstadoPlano: CambiarEstadoVersionPlano;
  },
  hoy: string,
) {
  const proyectoId = 1;
  const plantillas = await casos.cargarIniciales.ejecutar(SISTEMA);
  const plantilla = (nombre: string) => plantillas.find((p) => p.nombre === nombre)!.id;
  const estado = async (t: Tramite, e: Tramite["estado"], dias: number, nota: string | null = null) =>
    casos.cambiarEstadoTramite.ejecutar(SISTEMA, t.id, {
      revision: t.revision,
      estado: e,
      fecha: sumarDias(hoy, dias),
      nota,
    });
  const datos = (t: Tramite, cambios: Partial<DatosTramite>) =>
    casos.guardarTramite.ejecutar(SISTEMA, t.id, {
      revision: t.revision,
      expediente: t.expediente,
      vence_el: t.vence_el,
      tasa: t.tasa,
      tasa_pagada_el: t.tasa_pagada_el,
      requisitos: t.requisitos,
      documentos: t.documentos,
      nota: t.nota,
      ...cambios,
    });

  let visado = await casos.crearTramite.ejecutar(SISTEMA, proyectoId, {
    plantilla_id: plantilla("Visado de planos y honorarios"),
  });
  visado = await datos(visado, { requisitos: visado.requisitos.map((r) => ({ ...r, listo: true })) });
  visado = await estado(visado, "presentado", -40);
  await estado(visado, "aprobado", -30);

  let permiso = await casos.crearTramite.ejecutar(SISTEMA, proyectoId, {
    plantilla_id: plantilla("Legajo a construir y permiso de obra"),
  });
  permiso = await datos(permiso, {
    expediente: "EJ-0001/2026",
    requisitos: permiso.requisitos.map((r, i) => ({ ...r, listo: i < 4 })),
  });
  permiso = await estado(permiso, "presentado", -20);
  permiso = await estado(permiso, "observado", -8, "Pidieron corregir la planilla de iluminación (ejemplo).");
  permiso = await estado(permiso, "presentado", -3);
  await datos(permiso, { vence_el: sumarDias(hoy, 10) });

  const tasa = await casos.crearTramite.ejecutar(SISTEMA, proyectoId, {
    plantilla_id: plantilla("Liquidación de derechos de edificación"),
  });
  await datos(tasa, { tasa: { moneda: "ARS", monto: 350_000 }, vence_el: sumarDias(hoy, -2) });

  const subir = async (titulo: string, variante: 1 | 2) =>
    (await casos.subirPlano.ejecutar(SISTEMA, await planoDeEjemplo(titulo, variante))).archivo;
  let municipal = await casos.crearPlano.ejecutar(SISTEMA, proyectoId, {
    nombre: "Plano municipal",
    categoria: "municipal",
    archivo: await subir("Plano municipal", 1),
    nota: "Primera presentación (ejemplo).",
  });
  municipal = await casos.cambiarEstadoPlano.ejecutar(SISTEMA, municipal.id, 1, {
    revision: municipal.revision,
    estado: "visado",
    fecha: sumarDias(hoy, -30),
  });
  await casos.subirVersion.ejecutar(SISTEMA, municipal.id, {
    revision: municipal.revision,
    archivo: await subir("Plano municipal", 2),
    nota: "Agrega el quincho (ejemplo).",
  });
  await casos.crearPlano.ejecutar(SISTEMA, proyectoId, {
    nombre: "Estructura",
    categoria: "estructura",
    archivo: await subir("Estructura", 1),
    nota: null,
  });
}

/** Sprint 8: visitas, libro de obra y pendientes del proyecto de ejemplo (sin fotos: las sube el equipo). */
export async function cargarSeguimientoEjemplo(
  casos: {
    registrarVisita: RegistrarVisita;
    emitirAsiento: EmitirAsiento;
    crearPendiente: CrearPendiente;
    marcarPendiente: MarcarPendiente;
  },
  hoy: string,
) {
  const proyectoId = 1;
  const dia = (n: number) => sumarDias(hoy, n);
  const visita = (dias: number, observaciones: string, visible_cliente = true) =>
    casos.registrarVisita.ejecutar(SISTEMA, proyectoId, {
      fecha: dia(dias),
      observaciones,
      ubicacion: null,
      fotos: [],
      visible_cliente,
    });
  await visita(
    -21,
    "Replanteo y excavación de bases terminados. Suelo firme a 1,20 m, como indicaba el estudio.",
  );
  await visita(-9, "Hormigonado de platea. Se tomaron probetas. Curado con riego dos veces por día.");
  await visita(
    -2,
    "Mampostería de planta baja al 60 %. Revisar el vano de la ventana del dormitorio 2.",
    false,
  );

  const asiento = (tipo: "orden_servicio" | "nota_pedido", dias: number, asunto: string, texto: string) =>
    casos.emitirAsiento.ejecutar(SISTEMA, proyectoId, { tipo, fecha: dia(dias), asunto, texto });
  await asiento(
    "orden_servicio",
    -20,
    "Inicio de obra",
    "Se autoriza el inicio de los trabajos según plano visado.",
  );
  await asiento(
    "nota_pedido",
    -12,
    "Plano de detalle de escalera",
    "Se solicita el detalle constructivo de la escalera.",
  );
  await asiento(
    "orden_servicio",
    -9,
    "Curado de platea",
    "Mantener el riego de la platea durante 7 días como mínimo.",
  );

  const pendiente = (texto: string, responsable: string | null, dias: number | null) =>
    casos.crearPendiente.ejecutar(SISTEMA, proyectoId, {
      texto,
      responsable,
      vence_el: dias === null ? null : dia(dias),
    });
  const medidor = await pendiente("Pedir el medidor de obra a la cooperativa", "Cliente", -5);
  await casos.marcarPendiente.ejecutar(SISTEMA, medidor.id, { revision: medidor.revision, hecho: true });
  await pendiente("Definir modelo de aberturas", "Cliente", 7);
  await pendiente("Corregir vano de ventana del dormitorio 2", "Constructor", -1);
  await pendiente("Elegir cerámicos de baños", null, null);
}

/**
 * Sprint 9: tres contratos de alquiler de ejemplo (partes inventadas, teléfonos en ceros) con valores de IPC e ICL
 * ilustrativos, no los publicados. Quedan armados para que se vean los tres tipos de aviso.
 */
export async function cargarAlquileresEjemplo(
  indices: RepositorioIndices,
  casos: { crear: CrearContrato; registrarCobro: RegistrarCobroAlquiler },
  hoy: string,
) {
  const primero = `${hoy.slice(0, 8)}01`;
  const periodoHoy = hoy.slice(0, 7);
  // Hasta el mes pasado (los índices salen con atraso): IPC +2,5 % y ICL +2 % por mes.
  for (let n = 30; n >= 1; n--) {
    const periodo = sumarMesesAPeriodo(periodoHoy, -n);
    const ipc = Math.round(8000 * 1.025 ** (30 - n) * 100) / 100;
    const icl = Math.round(10 * 1.02 ** (30 - n) * 10_000) / 10_000;
    await indices.guardarValor({ serie: "IPC", periodo, valor: ipc }, SISTEMA.nombre);
    await indices.guardarValor({ serie: "ICL", periodo, valor: icl }, SISTEMA.nombre);
  }
  const parte = (nombre: string) => ({ nombre, telefono: "000 0000-0000", email: null });
  const contrato = (datos: Partial<DatosContrato>): DatosContrato => ({
    propiedad_id: null,
    inmueble: "Ejemplo",
    locador: parte("Propietario de ejemplo"),
    locatario: parte("Inquilino de ejemplo"),
    garante: null,
    inicio_el: primero,
    fin_el: sumarDias(sumarMeses(primero, 24), -1),
    moneda: "ARS",
    monto_inicial: 450_000,
    dia_de_pago: 10,
    regimen: "dnu_70_2023",
    ajuste: { indice: "IPC", frecuencia_meses: 3, atraso_meses: 2 },
    notas: "Contrato de ejemplo.",
    ...datos,
  });
  const cobrarHasta = async (
    id: number,
    inicio: string,
    mesesAntes: number,
    monto: (i: number) => number,
  ) => {
    for (let i = 0; ; i++) {
      const comienzo = sumarMeses(inicio, i);
      if (comienzo.slice(0, 7) > sumarMesesAPeriodo(periodoHoy, -mesesAntes)) break;
      await casos.registrarCobro.ejecutar(SISTEMA, id, {
        periodo: comienzo.slice(0, 7),
        fecha: `${comienzo.slice(0, 7)}-08`,
        monto: monto(i),
        medio: "transferencia",
        nota: null,
      });
    }
  };

  // DNU, IPC trimestral: el próximo ajuste cae el mes que viene y ya se puede calcular. Falta cobrar este mes.
  const inicioA = sumarMeses(primero, -5);
  const a = await casos.crear.ejecutar(
    SISTEMA,
    contrato({
      inmueble: "Departamento de ejemplo, Calle Falsa 123 2° B",
      locatario: parte("Inquilina de ejemplo"),
      inicio_el: inicioA,
      fin_el: sumarDias(sumarMeses(inicioA, 24), -1),
    }),
  );
  await cobrarHasta(a.contrato.id, inicioA, 1, (i) => a.tramos[Math.floor(i / 3)]?.monto ?? 450_000);

  // Ley 27.551, ICL anual: el ajuste es el 1° del mes que viene y el ICL de ese día todavía no se cargó.
  const inicioB = sumarMeses(primero, -23);
  const b = await casos.crear.ejecutar(
    SISTEMA,
    contrato({
      inmueble: "Casa de ejemplo, Pasaje Ejemplo 456",
      inicio_el: inicioB,
      fin_el: sumarDias(sumarMeses(inicioB, 36), -1),
      monto_inicial: 380_000,
      regimen: "ley_27551",
      ajuste: { indice: "ICL", frecuencia_meses: 12, atraso_meses: 0 },
      garante: parte("Garante de ejemplo"),
    }),
  );
  await cobrarHasta(b.contrato.id, inicioB, 0, (i) => b.tramos[Math.floor(i / 12)]?.monto ?? 380_000);

  // Local con 8 % fijo por semestre que termina en dos meses.
  const inicioC = sumarMeses(primero, -22);
  const c = await casos.crear.ejecutar(
    SISTEMA,
    contrato({
      inmueble: "Local comercial de ejemplo, Avenida Ejemplo 789",
      inicio_el: inicioC,
      fin_el: sumarDias(sumarMeses(primero, 2), -1),
      monto_inicial: 600_000,
      ajuste: { indice: "fijo", frecuencia_meses: 6, porcentaje: 8 },
    }),
  );
  await cobrarHasta(c.contrato.id, inicioC, 0, (i) => c.tramos[Math.floor(i / 6)]?.monto ?? 600_000);
}
