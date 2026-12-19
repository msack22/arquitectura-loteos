// Prueba corta de cada modelo de LLM_MODELOS (o los que se pasen): ¿llama a las herramientas y contesta en español?
// Uso: npm run probar-modelos -w @asociados/api [-- <modelo> <modelo> …]
import {
  asistenteCon,
  configDePrueba,
  esperar,
  numerosCitados,
  numerosPermitidos,
} from "./asistenteDePrueba.ts";

const PREGUNTA = "Busco terreno de hasta USD 40.000";
const config = configDePrueba();
const modelos = process.argv.slice(2).filter((a) => !a.startsWith("-"));

for (const modelo of modelos.length > 0 ? modelos : config.LLM_MODELOS) {
  const preguntar = await asistenteCon(config, modelo);
  const r = await preguntar(PREGUNTA);
  const usoHerramientas = r.llamadas.length > 0;
  const enEspanol = /\b(lote|terreno|tenemos|hay|disponible|precio|consult)/i.test(r.texto);
  const permitidos = numerosPermitidos(PREGUNTA, ...r.llamadas.map((l) => l.resultado));
  const inventados = numerosCitados(r.texto).filter((n) => !permitidos.has(n));
  const bien = !r.error && usoHerramientas && enEspanol && inventados.length === 0;
  console.log(`${bien ? "ok  " : "MAL "}${modelo} (${r.segundos} s)`);
  console.log(
    `      herramientas: ${r.llamadas.map((l) => l.herramienta).join(", ") || "ninguna"} · tarjetas: ${r.tarjetas.length}` +
      ` · español: ${enEspanol ? "sí" : "no"}${inventados.length ? ` · inventó: ${inventados.join(", ")}` : ""}`,
  );
  if (r.error) console.log(`      error: ${r.error}`);
  await esperar(2000);
}
