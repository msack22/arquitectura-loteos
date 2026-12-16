import { construirApp } from "./app.ts";
import { cargarConfig } from "./config.ts";
import { crearContenedor } from "./contenedor.ts";

const config = cargarConfig();
const contenedor = crearContenedor(config);
await contenedor.preparar();
const app = await construirApp(config, contenedor);

if (!config.DATABASE_URL) {
  app.log.warn("Sin DATABASE_URL: los datos viven en memoria (ejemplos) y se pierden al reiniciar.");
}

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const senal of ["SIGINT", "SIGTERM"] as const) {
  process.on(senal, () => void app.close().then(() => process.exit(0)));
}
