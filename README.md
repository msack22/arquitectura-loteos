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
npm run dev          # web en http://127.0.0.1:5173 y API en http://127.0.0.1:3101
```

Para el mapa 3D, copiá `apps/web/public/config.example.js` como `config.js` y cargá la clave de Google. Cómo crearla
sin salir del cupo gratis, y cómo pasar el plano del agrimensor a GeoJSON: [docs/MAPA-3D.md](docs/MAPA-3D.md).

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas de todos los paquetes |
| `npm run lint` / `npm run typecheck` | Revisión de código y tipos |
| `npm run lotes` | Genera el loteo de ejemplo (`apps/web/public/lotes.geojson`) |
| `npm run validar-lotes` | Valida el GeoJSON de lotes antes de publicarlo |

Documentación: [arquitectura](docs/ARQUITECTURA.md) · [seguridad](docs/SEGURIDAD.md) · [mapa 3D](docs/MAPA-3D.md).

> Estado: Sprint 2 (sitio público renovado). Las propiedades son ejemplos en `apps/web/public/propiedades.json`
> hasta que el Sprint 3 las sirva desde la API.
