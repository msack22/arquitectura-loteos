import {
  OPERACIONES,
  TIPOS_PROPIEDAD,
  type LoteMencionado,
  type Propiedad,
  type TarjetaPropiedad,
} from "@asociados/shared";
import { z } from "zod";
import {
  buscarLotes,
  buscarPropiedades,
  comparar,
  resumenPropiedad,
  tarjetaPropiedad,
  verPropiedad,
} from "../dominio/busquedas.ts";
import type { FuentePublicada, Herramienta } from "./puertos.ts";

const Monto = z.number().nonnegative().max(1_000_000_000);
const M2 = z.number().nonnegative().max(10_000_000);
const opcional = <T extends z.ZodType>(e: T) =>
  e
    .optional()
    .nullable()
    .transform((v) => v ?? undefined);

/** Lo que encontraron las herramientas en este turno: se manda como tarjetas y lotes para el mapa. */
export class Hallazgos {
  readonly propiedades = new Map<number, TarjetaPropiedad>();
  /** Por loteo y lote (el mismo id de lote puede estar en dos loteos), con la etiqueta para WhatsApp. */
  readonly lotes = new Map<string, LoteMencionado & { etiqueta: string }>();

  anotarPropiedades(ps: Propiedad[]) {
    for (const p of ps) this.propiedades.set(p.id, tarjetaPropiedad(p));
  }
}

function herramienta<E extends z.ZodObject>(
  nombre: string,
  descripcion: string,
  esquema: E,
  ejecutar: (a: z.infer<E>) => Promise<unknown>,
): Herramienta {
  return { nombre, descripcion, esquema, ejecutar: (a) => ejecutar(esquema.parse(a)) };
}

export function herramientasDelAsistente(fuente: FuentePublicada, hoy: string, h: Hallazgos): Herramienta[] {
  return [
    herramienta(
      "buscar_propiedades",
      "Busca propiedades publicadas (venta, alquiler o loteo) con filtros. Devuelve hasta 6 y el total encontrado. " +
        "Los precios son de la moneda indicada; no conviertas monedas.",
      z.object({
        operacion: opcional(z.enum(OPERACIONES)),
        tipo: opcional(z.enum(TIPOS_PROPIEDAD)),
        moneda: opcional(z.enum(["USD", "ARS"])),
        precio_min: opcional(Monto),
        precio_max: opcional(Monto),
        superficie_min: opcional(M2),
        superficie_max: opcional(M2),
        dormitorios_min: opcional(z.number().int().min(0).max(20)),
        zona: opcional(z.string().trim().max(80).describe("Barrio, localidad o calle")),
        limite: opcional(z.number().int().min(1).max(6)),
      }),
      async (f) => {
        const r = buscarPropiedades(await fuente.propiedades(), f);
        h.anotarPropiedades(r.resultados);
        return { total: r.total, resultados: r.resultados.map(resumenPropiedad) };
      },
    ),
    herramienta(
      "buscar_lotes",
      "Busca lotes disponibles o reservados dentro de los loteos (precio en dólares). Nunca devuelve vendidos.",
      z.object({
        loteo: opcional(z.string().trim().max(80)),
        manzana: opcional(z.string().trim().max(10)),
        estado: opcional(z.enum(["disponible", "reservado"])),
        precio_min_usd: opcional(Monto),
        precio_max_usd: opcional(Monto),
        superficie_min: opcional(M2),
        superficie_max: opcional(M2),
        limite: opcional(z.number().int().min(1).max(10)),
      }),
      async (f) => {
        const loteos = await fuente.loteos();
        const r = buscarLotes(loteos, f, hoy);
        // La tarjeta del loteo (su ficha tiene el mapa) acompaña a los lotes encontrados.
        h.anotarPropiedades(
          loteos
            .filter((l) => r.resultados.some((x) => x.propiedad_id === l.propiedad.id))
            .map((l) => l.propiedad),
        );
        for (const l of r.resultados) {
          h.lotes.set(`${l.propiedad_id}:${l.lote_id}`, {
            propiedad_id: l.propiedad_id,
            lote_id: l.lote_id,
            etiqueta: `${l.lote_id} (${l.loteo})`,
          });
        }
        return r;
      },
    ),
    herramienta(
      "ver_propiedad",
      "Ficha completa de una propiedad publicada por su id: descripción, servicios, medidas.",
      z.object({ id: z.number().int().positive() }),
      async ({ id }) => {
        const propiedades = await fuente.propiedades();
        const r = verPropiedad(propiedades, id);
        if (r.encontrada) h.anotarPropiedades(propiedades.filter((p) => p.id === id));
        return r;
      },
    ),
    herramienta(
      "comparar",
      "Compara de 2 a 4 propiedades publicadas con los mismos datos.",
      z.object({ ids: z.array(z.number().int().positive()).min(2).max(4) }),
      async ({ ids }) => {
        const propiedades = await fuente.propiedades();
        const r = comparar(propiedades, ids);
        h.anotarPropiedades(propiedades.filter((p) => r.propiedades.some((x) => x.id === p.id)));
        return r;
      },
    ),
  ];
}
