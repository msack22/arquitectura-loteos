import { construirApp } from "./app.ts";
import { cargarConfig } from "./config.ts";
import { crearContenedor } from "./contenedor.ts";

const config = cargarConfig();
const app = await construirApp(config, crearContenedor(config));

try {
  await app.listen({ host: config.HOST, port: config.PORT });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const senal of ["SIGINT", "SIGTERM"] as const) {
  process.on(senal, () => void app.close().then(() => process.exit(0)));
}
