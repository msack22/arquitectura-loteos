import type { PlantillaTramiteEntrada } from "@asociados/shared";

const REVISAR = "Revisá los requisitos con el ente antes de presentarlo: cambian seguido.";

/**
 * Punto de partida para Gualeguaychú, armado con la información pública del plan (sección 2.2). Se cargan desde
 * el panel con un botón y después el estudio las corrige: los requisitos y los entes cambian, por eso no están
 * fijos en el código.
 */
export const PLANTILLAS_GUALEGUAYCHU: PlantillaTramiteEntrada[] = [
  {
    municipio: "Gualeguaychú",
    nombre: "Visado de planos y honorarios",
    ente: "Colegio de Arquitectos de Entre Ríos",
    descripcion: `Obligatorio antes de empezar la obra. ${REVISAR}`,
    requisitos: [
      "Planos del proyecto en PDF",
      "Cálculo de honorarios del sistema de autogestión del Colegio (Res. 2049/26)",
    ],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Legajo a construir y permiso de obra",
    ente: "Dirección de Obras Privadas (GualeActiva)",
    descripcion: `Se presenta por la plataforma GualeActiva, todo en PDF. ${REVISAR}`,
    requisitos: [
      "Planos visados",
      "Planilla de locales",
      "Planilla de carpinterías",
      "Planilla de iluminación y ventilación",
      "Instalación eléctrica",
      "Estructura o memoria de cálculo",
    ],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Liquidación de derechos de edificación",
    ente: "Municipalidad de Gualeguaychú",
    descripcion: `Tasas de la Ordenanza 12865/2024. ${REVISAR}`,
    requisitos: ["Liquidación emitida", "Comprobante de pago"],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Conexión de cloaca",
    ente: "Prestadora del servicio de cloacas",
    descripcion: REVISAR,
    requisitos: [],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Medidor eléctrico",
    ente: "Distribuidora eléctrica",
    descripcion: REVISAR,
    requisitos: [],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Conexión de gas",
    ente: "Distribuidora de gas",
    descripcion: REVISAR,
    requisitos: ["Planos de la instalación de gas firmados por un matriculado"],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Final de obra",
    ente: "Dirección de Obras Privadas",
    descripcion: `Al iniciarlo se paga un sellado de 2 UTM. ${REVISAR}`,
    requisitos: ["Planos conforme a obra", "Sellado de inicio pagado"],
    vigencia_dias: null,
    activa: true,
  },
  {
    municipio: "Gualeguaychú",
    nombre: "Regularización de obra sin permiso",
    ente: "Dirección de Obras Privadas",
    descripcion:
      "Para obras hechas sin permiso (Ord. 11913/15). Empezar una obra sin permiso tiene multa de 500 UTM " +
      `(Ord. 11963/15). ${REVISAR}`,
    requisitos: ["Relevamiento de lo construido"],
    vigencia_dias: null,
    activa: true,
  },
];
