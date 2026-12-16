import type { PlantillaPresupuesto, RubroEntrada, Unidad } from "@asociados/shared";

/**
 * Plantillas de rubros (en datos: una plantilla nueva es una entrada más, sin tocar el resto). Traen los rubros
 * e ítems habituales de una vivienda con cantidades y precios en cero, para completar en cada obra.
 */
const item = (descripcion: string, unidad: Unidad) => ({
  descripcion,
  unidad,
  cantidad: 0,
  precio_materiales: 0,
  precio_mano_obra: 0,
});

const VIVIENDA: RubroEntrada[] = [
  {
    nombre: "Trabajos preliminares",
    items: [
      item("Limpieza y nivelación del terreno", "m2"),
      item("Replanteo", "gl"),
      item("Obrador y cerco", "gl"),
    ],
  },
  {
    nombre: "Movimiento de suelos",
    items: [item("Excavación de zanjas para fundación", "m3"), item("Relleno y compactación", "m3")],
  },
  {
    nombre: "Fundaciones",
    items: [item("Hormigón de limpieza", "m3"), item("Vigas de fundación de HºAº", "m3"), item("Bases", "u")],
  },
  {
    nombre: "Estructura de HºAº",
    items: [item("Columnas", "m3"), item("Vigas", "m3"), item("Losas", "m2")],
  },
  {
    nombre: "Mampostería",
    items: [
      item("Capa aisladora horizontal", "ml"),
      item("Muro de ladrillo hueco de 18 cm", "m2"),
      item("Tabique de ladrillo hueco de 12 cm", "m2"),
    ],
  },
  {
    nombre: "Cubierta",
    items: [
      item("Estructura de cubierta", "m2"),
      item("Aislación térmica e hidrófuga", "m2"),
      item("Cubierta de chapa", "m2"),
    ],
  },
  { nombre: "Revoques", items: [item("Grueso y fino interior", "m2"), item("Revoque exterior", "m2")] },
  {
    nombre: "Contrapisos y carpetas",
    items: [item("Contrapiso", "m2"), item("Carpeta de nivelación", "m2")],
  },
  {
    nombre: "Pisos y revestimientos",
    items: [item("Porcellanato", "m2"), item("Revestimiento de baño y cocina", "m2"), item("Zócalos", "ml")],
  },
  {
    nombre: "Instalación sanitaria",
    items: [
      item("Agua fría y caliente", "gl"),
      item("Desagües cloacales y pluviales", "gl"),
      item("Artefactos y griferías", "u"),
    ],
  },
  { nombre: "Instalación de gas", items: [item("Instalación de gas", "gl")] },
  { nombre: "Instalación eléctrica", items: [item("Bocas", "u"), item("Tablero y puesta a tierra", "u")] },
  {
    nombre: "Carpinterías",
    items: [
      item("Aberturas exteriores", "u"),
      item("Puertas interiores", "u"),
      item("Muebles de cocina", "ml"),
    ],
  },
  { nombre: "Pintura", items: [item("Pintura interior", "m2"), item("Pintura exterior", "m2")] },
  { nombre: "Limpieza de obra", items: [item("Limpieza final", "gl")] },
];

export const PLANTILLAS: Record<PlantillaPresupuesto, readonly RubroEntrada[]> = {
  vivienda: VIVIENDA,
  vacia: [],
};
