// Carga las propiedades y loteos de ejemplo en una base VACÍA (solo desarrollo). Uso: npm run sembrar -w @asociados/api
import { crearPool } from "../compartido/postgres.ts";
import { relojDelSistema } from "../compartido/reloj.ts";
import { cargarConfig } from "../config.ts";
import { cargarDatosEjemplo } from "../datosEjemplo.ts";
import { ImportarPlano } from "../modulos/loteos/aplicacion/casosDeUso.ts";
import { LoteosPostgres } from "../modulos/loteos/infraestructura/postgres.ts";
import { ObtenerPropiedad } from "../modulos/propiedades/aplicacion/casosDeUso.ts";
import { PropiedadesPostgres } from "../modulos/propiedades/infraestructura/postgres.ts";

const config = cargarConfig();
if (config.NODE_ENV === "production") throw new Error("Los datos de ejemplo no van a producción.");
if (!config.DATABASE_URL) throw new Error("Falta DATABASE_URL en .env");
const pool = crearPool(config.DATABASE_URL);
try {
  const propiedades = new PropiedadesPostgres(pool);
  if ((await propiedades.listar()).length > 0)
    throw new Error("La base ya tiene propiedades: no se siembra.");
  const importar = new ImportarPlano(
    new LoteosPostgres(pool),
    new ObtenerPropiedad(propiedades),
    relojDelSistema,
  );
  console.log(`Cargadas ${await cargarDatosEjemplo(propiedades, importar)} propiedades de ejemplo.`);
} finally {
  await pool.end();
}
