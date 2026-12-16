import { PropiedadSchema, type Propiedad } from "@asociados/shared";
import type { Pool } from "../../../compartido/postgres.ts";
import type { DatosPropiedad, RepositorioPropiedades } from "../aplicacion/puertos.ts";

interface Fila {
  id: number;
  slug: string;
  datos: Omit<Propiedad, "id" | "slug">;
}

/** Lo que sale de la base también se valida: un dato roto no llega al sitio. */
const aPropiedad = (f: Fila): Propiedad => PropiedadSchema.parse({ ...f.datos, id: f.id, slug: f.slug });

const separar = ({ slug, ...datos }: DatosPropiedad) => ({ slug, datos });

export class PropiedadesPostgres implements RepositorioPropiedades {
  constructor(private readonly pool: Pool) {}

  async listar() {
    const r = await this.pool.query<Fila>(
      "SELECT id, slug, datos FROM propiedades ORDER BY id DESC LIMIT 5000",
    );
    return r.rows.map(aPropiedad);
  }

  async obtener(id: number) {
    const r = await this.pool.query<Fila>("SELECT id, slug, datos FROM propiedades WHERE id = $1", [id]);
    return r.rows[0] ? aPropiedad(r.rows[0]) : null;
  }

  async crear(entrada: DatosPropiedad) {
    const { slug, datos } = separar(entrada);
    const r = await this.pool.query<Fila>(
      "INSERT INTO propiedades (slug, operacion, datos) VALUES ($1, $2, $3) RETURNING id, slug, datos",
      [slug, datos.operacion, datos],
    );
    return aPropiedad(r.rows[0]!);
  }

  async actualizar(id: number, entrada: DatosPropiedad) {
    const { slug, datos } = separar(entrada);
    const r = await this.pool.query<Fila>(
      `UPDATE propiedades SET slug = $2, operacion = $3, datos = $4, actualizada_el = now()
       WHERE id = $1 RETURNING id, slug, datos`,
      [id, slug, datos.operacion, datos],
    );
    return r.rows[0] ? aPropiedad(r.rows[0]) : null;
  }
}
