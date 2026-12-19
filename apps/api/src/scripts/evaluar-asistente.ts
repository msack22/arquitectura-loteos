// Corre el set de evaluación (apps/api/evaluacion/asistente.json) contra el modelo real.
// Uso: npm run evaluar-asistente -w @asociados/api [-- --modelo <id>] [-- --solo 5]
// Sale con código 1 si alguna respuesta falla. No imprime la clave ni guarda las respuestas.
import { readFileSync } from "node:fs";
import {
  asistenteCon,
  configDePrueba,
  esperar,
  numerosCitados,
  numerosPermitidos,
} from "./asistenteDePrueba.ts";

interface Pregunta {
  categoria: string;
  pregunta: string;
  herramientas?: string[];
  sin_herramientas?: boolean;
  ids?: number[];
}
const set = JSON.parse(readFileSync(new URL("../../evaluacion/asistente.json", import.meta.url), "utf8")) as {
  excluir_siempre: number[];
  preguntas: Pregunta[];
};

const argumento = (nombre: string) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const config = configDePrueba();
const modelo = argumento("modelo") ?? config.LLM_MODELOS[0]!;
const preguntas = set.preguntas.slice(0, Number(argumento("solo") ?? set.preguntas.length));
const preguntar = await asistenteCon(config, modelo);

console.log(`Modelo: ${modelo} · ${preguntas.length} preguntas\n`);
let fallas = 0;
for (const [i, p] of preguntas.entries()) {
  const r = await preguntar(p.pregunta);
  const usadas = [...new Set(r.llamadas.map((l) => l.herramienta))];
  const problemas: string[] = [];
  if (r.error) problemas.push(`el modelo falló: ${r.error}`);
  if (!r.texto.trim()) problemas.push("respuesta vacía");
  const permitidos = numerosPermitidos(p.pregunta, ...r.llamadas.map((l) => l.resultado));
  const inventados = numerosCitados(r.texto).filter((n) => !permitidos.has(n));
  if (inventados.length > 0)
    problemas.push(`números que no salen de las herramientas: ${inventados.join(", ")}`);
  if (p.herramientas && !p.herramientas.some((h) => usadas.includes(h))) {
    problemas.push(`no usó ${p.herramientas.join(" ni ")}`);
  }
  if (p.sin_herramientas && usadas.length > 0) problemas.push(`no debía buscar (usó ${usadas.join(", ")})`);
  if (p.ids && !p.ids.some((id) => r.tarjetas.includes(id))) {
    problemas.push(`faltó alguna de ${p.ids.join(", ")} (mostró ${r.tarjetas.join(", ") || "ninguna"})`);
  }
  const prohibidas = r.tarjetas.filter((id) => set.excluir_siempre.includes(id));
  if (prohibidas.length > 0) problemas.push(`mostró lo vendido o alquilado: ${prohibidas.join(", ")}`);
  if (/<script|<a\s|https?:\/\//i.test(r.texto)) problemas.push("puso HTML o links en el texto");

  const marca = problemas.length === 0 ? "ok  " : "MAL ";
  console.log(`${marca}${String(i + 1).padStart(2)}. [${p.categoria}] ${p.pregunta} (${r.segundos} s)`);
  console.log(
    `      herramientas: ${usadas.join(", ") || "ninguna"} · tarjetas: ${r.tarjetas.join(", ") || "-"}`,
  );
  for (const problema of problemas) console.log(`      ✗ ${problema}`);
  if (problemas.length > 0) {
    fallas++;
    console.log(`      respuesta: ${r.texto.replace(/\s+/g, " ").slice(0, 300)}`);
  }
  await esperar(2000); // la API gratuita de NVIDIA permite unas 40 consultas por minuto
}

console.log(`\n${preguntas.length - fallas}/${preguntas.length} bien.`);
process.exit(fallas === 0 ? 0 : 1);
