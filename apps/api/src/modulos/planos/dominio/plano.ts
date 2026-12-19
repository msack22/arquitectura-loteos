import {
  ETIQUETA_ESTADO_PLANO,
  type CategoriaPlano,
  type DatosPlano,
  type EstadoVersionPlano,
  type VersionPlano,
} from "@asociados/shared";
import { conflicto, ErrorDeDominio } from "../../../compartido/errores.ts";

export interface PlanoGuardado {
  id: number;
  proyecto_id: number;
  revision: number;
  nombre: string;
  categoria: CategoriaPlano;
  /** De la primera a la última. Una versión no se borra ni se reemplaza: el historial queda completo. */
  versiones: VersionPlano[];
  creado_por: string;
  creado_el: string;
}

interface Contexto {
  por: string;
  ahora: string;
}

const invalido = (mensaje: string) => new ErrorDeDominio(mensaje, "plano_invalido", 422);

const version = (numero: number, archivo: string, nota: string | null, c: Contexto): VersionPlano => ({
  numero,
  archivo,
  estado: "borrador",
  nota,
  subida_por: c.por,
  subida_el: c.ahora,
  estado_el: null,
  estado_por: null,
});

export function nuevoPlano(
  d: DatosPlano & { archivo: string; nota: string | null },
  c: Contexto & { proyectoId: number },
): Omit<PlanoGuardado, "id"> {
  return {
    proyecto_id: c.proyectoId,
    revision: 1,
    nombre: d.nombre,
    categoria: d.categoria,
    versiones: [version(1, d.archivo, d.nota, c)],
    creado_por: c.por,
    creado_el: c.ahora,
  };
}

export function editarPlano(p: PlanoGuardado, d: DatosPlano): PlanoGuardado {
  return { ...p, revision: p.revision + 1, nombre: d.nombre, categoria: d.categoria };
}

/** Un PDF nuevo es la versión siguiente y arranca en borrador (lo visado es la versión anterior). */
export function agregarVersion(
  p: PlanoGuardado,
  d: { archivo: string; nota: string | null },
  c: Contexto,
): PlanoGuardado {
  const repetida = p.versiones.find((v) => v.archivo === d.archivo);
  if (repetida) throw invalido(`Ese PDF ya es la versión ${repetida.numero}.`);
  const numero = p.versiones.at(-1)!.numero + 1;
  return {
    ...p,
    revision: p.revision + 1,
    versiones: [...p.versiones, version(numero, d.archivo, d.nota, c)],
  };
}

/** A dónde puede pasar cada estado. Hacia atrás se deshace un error de carga. */
const TRANSICIONES: Record<EstadoVersionPlano, readonly EstadoVersionPlano[]> = {
  borrador: ["visado"],
  visado: ["conforme_a_obra", "borrador"],
  conforme_a_obra: ["visado"],
};

/**
 * Visado: la fecha del sello del Colegio (puede ser anterior a la carga del PDF). Conforme a obra: solo la última
 * versión, porque es la que refleja lo construido.
 */
export function cambiarEstadoVersion(
  p: PlanoGuardado,
  numero: number,
  cambio: { estado: EstadoVersionPlano; fecha: string },
  c: { por: string; hoy: string },
): PlanoGuardado {
  const v = p.versiones.find((x) => x.numero === numero);
  if (!v) throw new ErrorDeDominio("Esa versión no existe.", "no_encontrado", 404);
  if (!TRANSICIONES[v.estado].includes(cambio.estado)) {
    throw conflicto(
      `Una versión ${ETIQUETA_ESTADO_PLANO[v.estado].toLowerCase()} no puede pasar a ` +
        `${ETIQUETA_ESTADO_PLANO[cambio.estado].toLowerCase()}.`,
    );
  }
  if (cambio.fecha > c.hoy) throw invalido("La fecha no puede ser futura.");
  if (cambio.estado === "conforme_a_obra" && numero !== p.versiones.at(-1)!.numero) {
    throw invalido("Solo la última versión puede ser conforme a obra. Subí el PDF final como versión nueva.");
  }
  const vuelve = cambio.estado === "borrador";
  const nueva: VersionPlano = {
    ...v,
    estado: cambio.estado,
    estado_el: vuelve ? null : cambio.fecha,
    estado_por: vuelve ? null : c.por,
  };
  return {
    ...p,
    revision: p.revision + 1,
    versiones: p.versiones.map((x) => (x.numero === numero ? nueva : x)),
  };
}
