# Arquitectura y loteos

Renovación del sitio de un estudio de arquitectura e ingeniería que también vende loteos y administra ventas y alquileres, más un panel interno.

- **Sitio público:** loteos con mapa 3D interactivo (CesiumJS + Google Photorealistic 3D Tiles), propiedades en venta y alquiler, consultas por WhatsApp.
- **Panel con login:** carga de loteos, ventas y alquileres, y gestión de proyectos de arquitectura: presupuestos, gastos, trámites, planos, línea de tiempo y libro de obra.

Stack: React + Vite + TypeScript, Node.js (Fastify), PostgreSQL + PostGIS.

El plan completo, con la investigación y los sprints, está en [PLAN-DE-DESARROLLO.md](PLAN-DE-DESARROLLO.md).

## Arrancar en local

Necesita Node 24 (`.nvmrc`).

```sh
npm install
npm run marca        # baja el logo y las fotos del sitio actual (no se versionan)
cp .env.example .env # completá USUARIO_DESARROLLO_EMAIL y USUARIO_DESARROLLO_CONTRASENA para entrar al panel
npm run dev          # web en http://127.0.0.1:5173 y API en http://127.0.0.1:3101
```

Sin `DATABASE_URL`, la API guarda todo **en memoria** con los datos de ejemplo de `apps/api/datos-ejemplo` (se pierde
al reiniciar). El panel está en http://127.0.0.1:5173/panel.

**Con Postgres + PostGIS** (Docker): completá las claves de `.env`, `docker compose up -d`, poné `DATABASE_URL` y:

```sh
npm run migrar -w @asociados/api        # crea las tablas
npm run sembrar -w @asociados/api       # opcional: carga los ejemplos en una base vacía
npm run crear-usuario -w @asociados/api # pide email, nombre, rol y contraseña por teclado
```

Para el asistente de búsqueda, cargá `NVIDIA_API_KEY` (gratis en build.nvidia.com) y `LLM_MODELOS` en `.env`; sin
clave el chat responde derivando a WhatsApp.

Para el mapa 3D, copiá `apps/web/public/config.example.js` como `config.js` y cargá la clave de Google. Cómo crearla
sin salir del cupo gratis, y cómo pasar el plano del agrimensor a GeoJSON: [docs/MAPA-3D.md](docs/MAPA-3D.md).

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas de todos los paquetes |
| `npm run lint` / `npm run typecheck` | Revisión de código y tipos |
| `npm run lotes` | Genera los loteos de ejemplo (`apps/api/datos-ejemplo/loteos/`) sobre manzanas reales de `scripts/manzanas-ejemplo.json` |
| `npm run validar-lotes` | Valida el GeoJSON de lotes antes de publicarlo |
| `npm run probar-modelos -w @asociados/api` | Prueba corta de cada modelo de `LLM_MODELOS` (necesita `NVIDIA_API_KEY`) |
| `npm run evaluar-asistente -w @asociados/api` | Corre las 30 preguntas de evaluación del asistente contra el modelo real |

Documentación: [arquitectura](docs/ARQUITECTURA.md) · [seguridad](docs/SEGURIDAD.md) · [mapa 3D](docs/MAPA-3D.md).

> Estado: Sprint 10 (asistente de búsqueda en el sitio público: chat con LangChain y NVIDIA NIM que busca en lo publicado, muestra tarjetas, resalta lotes en el mapa y deriva a WhatsApp; sin clave deriva directo), Sprint 9 (contratos de alquiler con ajuste automático por ICL, IPC o porcentaje fijo, régimen Ley 27.551 o DNU 70/2023, cobros por mes y avisos de ajuste, índice faltante, cobro atrasado y fin de contrato), Sprint 8 (seguimiento de obra desde el celular: visitas con fotos y ubicación, libro de obra con OS y NP numeradas y PDF, pendientes, portal privado del cliente y panel instalable como app), mapa 3D del loteo con vista desde el lote y fotos 360°, rediseño V1 del sitio público (bordó, Montserrat y portada editorial) y Sprint 7 (trámites desde plantillas por municipio con avisos de vencimiento, y planos en PDF con versiones y visor; antes: gastos, tablero presupuestado contra real y certificados de avance con PDF; presupuestos con versiones, actualización por ICC/CAC, comparación y PDF; proyectos, etapas, honorarios, cobros, línea de tiempo y contactos). Los datos de ejemplo son inventados.
