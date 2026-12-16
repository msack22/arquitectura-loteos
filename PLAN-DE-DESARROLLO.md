# Plan de desarrollo

Plataforma para un estudio de arquitectura que además comercializa loteos, ventas y alquileres.
Tiene dos caras:

- **Sitio público**: loteos con mapa 3D interactivo, propiedades en venta y en alquiler, consultas por WhatsApp.
- **Panel interno con login**: carga de loteos, ventas y alquileres, y gestión completa de proyectos de arquitectura
  (presupuestos, gastos, trámites, planos y seguimiento de obra).

Vista previa del diseño (lienzo en Claude): https://claude.ai/artifact/NACRnqhc4xLrLm8QPMCe4f

---

## 1. Decisiones de base

| Tema | Decisión | Por qué |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript, React Router, TanStack Query | Lo pedido (React). Vite se justifica porque hay varias pantallas, login y panel; el mapa sigue cargando Cesium por CDN. |
| Estilos | CSS con variables (tokens) tomados del editor actual, CSS Modules | "Mismos colores y formas": no hace falta un framework de UI. |
| Backend | Node.js 22 LTS + Fastify + TypeScript, validación con Zod | Lo pedido (Node). Fastify es rápido, tipado y con buen ecosistema de plugins (cookies, multipart, rate limit). |
| Base de datos | PostgreSQL 16 + PostGIS | Los lotes son polígonos: PostGIS los guarda y los devuelve como GeoJSON (`ST_AsGeoJSON`). |
| Acceso a datos | Drizzle ORM + SQL directo para geometrías | Drizzle maneja tipos y migraciones; las consultas espaciales van en SQL. |
| Archivos (planos, fotos, comprobantes) | Almacenamiento S3 compatible (MinIO en local, Cloudflare R2 o S3 en producción), URLs firmadas | Los planos pesan; no van en la base. |
| Autenticación | Email + contraseña (argon2), sesión en cookie `httpOnly` + `SameSite=Lax`, roles | Simple y seguro. Sin tokens en `localStorage`. |
| Mapa 3D | CesiumJS **1.148.1** por CDN (versión fijada) + Google Photorealistic 3D Tiles. Sin Cesium ion. | Requisito. Última versión publicada (diciembre 2026). |
| Monorepo | npm workspaces: `apps/web`, `apps/api`, `packages/shared` (tipos y esquemas Zod compartidos) | Un solo repo, tipos compartidos entre front y back. |
| Infra local | Docker Compose: Postgres/PostGIS + MinIO | `docker compose up` y listo. |

**Cambio respecto del pedido original del mapa:** la "Fase 2" pedía backend en Go; se hace en **Node.js** como pediste para todo el proyecto. El resto del pedido (Postgres + PostGIS, admin con login, registro de leads) se mantiene.

**Datos sensibles:** el repo es público. Ninguna API key, contraseña, dato de clientes ni plano real va al repo. Las claves viven en `.env` / `config.js` ignorados por git, con archivos `.example` de muestra.

---

## 2. Investigación: cómo trabaja un arquitecto y dónde se le complica

### 2.1 Etapas del encargo profesional

Según el Manual del Ejercicio Profesional del CPAU y la guía "Usted y su arquitecto", el trabajo se ordena en:

1. **Croquis preliminar**: primera idea, programa de necesidades, terreno.
2. **Anteproyecto**: plantas, cortes y vistas a escala; costo estimado.
3. **Documentación de proyecto**: planos municipales, estructura, instalaciones, planillas, pliego.
4. **Presupuesto o licitación**: cómputo métrico y presupuesto, comparación de ofertas de contratistas.
5. **Dirección de obra**: visitas, órdenes de servicio, certificados de avance, control de calidad.
6. **Final de obra**: planos conforme a obra y trámite municipal de final.

Los honorarios se calculan por etapa. En Entre Ríos el **Colegio de Arquitectos** fija la base de cálculo
(por ejemplo, la Res. 2083/26 la fija en el 60 % del precio del m² publicado) y exige adjuntar el cálculo de
honorarios de su sistema de autogestión al pedir el **visado** (Res. 2049/26). El visado es obligatorio antes de
empezar la obra.

### 2.2 Trámites típicos en Gualeguaychú

- **Visado** de planos y honorarios en el Colegio de Arquitectos de Entre Ríos.
- **Legajo a construir y permiso de obra** en la Dirección de Obras Privadas, por la plataforma **GualeActiva**:
  planillas de locales, carpinterías, iluminación y ventilación, eléctrica, estructura o memoria de cálculo, en PDF.
- **Liquidación de derechos de edificación** (tasas de la Ordenanza 12865/2024).
- **Conexiones**: cloaca, medidor eléctrico, gas.
- **Final de obra** (sellado de 2 UTM al iniciar).
- **Regularización** de obras hechas sin permiso (Ord. 11913/15); empezar sin permiso tiene multa de 500 UTM (Ord. 11963/15).

Los trámites se modelan como **plantillas por municipio**, así se agregan otras ciudades sin tocar código.

### 2.3 Problemas comunes (lo que el sistema tiene que resolver)

| Problema | Cómo lo resolvemos |
|---|---|
| La información está repartida entre planillas, WhatsApp, mails y carpetas. | Todo cuelga de un **proyecto**: presupuesto, gastos, trámites, planos, fotos y bitácora en un solo lugar. |
| Presupuestos que quedan viejos por la inflación. | Presupuesto en USD y pesos con tipo de cambio, y **actualización por índice** (ICC del INDEC o índice CAC), con versiones comparables. |
| No saber si la obra va dentro del presupuesto. | Cada gasto se asocia a un rubro; tablero de **presupuestado contra real** y desvío por rubro. |
| Cobrar el avance sin discusiones. | **Certificados de avance** por rubro con fotos de respaldo, enviados al cliente. |
| Trámites que se traban o vencen. | Checklist por municipio con estado, fechas, tasas pagadas, documento adjunto y **aviso de vencimiento**. |
| Versiones de planos confusas. | Biblioteca de planos con **versionado** (v1, v2, visado, conforme a obra) y visor PDF. |
| El libro de obra en papel se pierde. | **Libro de obra digital**: órdenes de servicio, notas de pedido y visitas con fotos y ubicación, desde el celular. |
| El cliente pregunta todo el tiempo "¿cómo va?". | **Portal del cliente** de solo lectura (link privado) con avance, fotos y pagos. |
| Rehacer cálculos de m² y costo a mano. | El **editor de planos** calcula superficies y arma el presupuesto base desde el plano. |

Herramientas existentes revisadas: Monograph, BigTime, ArchiSnapper (reportes de obra y punch list), apps de libro de
órdenes digital (CSCAE en España, LTEC en Chile), iNeo y similares para partes diarios. Ninguna junta presupuesto,
trámites argentinos, libro de obra y venta de lotes en una sola herramienta: ese es el hueco.

### 2.4 Alquileres

Desde el DNU 70/2023 la frecuencia y el índice de ajuste son de libre pacto (IPC, ICL, otro). Los contratos
anteriores siguen con la Ley 27.551 (ajuste anual por ICL). El sistema guarda, por contrato, el **índice**, la
**frecuencia** y el **régimen**, y calcula el próximo ajuste con los valores publicados por INDEC y BCRA.

### 2.5 Mapa 3D y costos de Google

- `Cesium.createGooglePhotorealistic3DTileset(apiOptions, tilesetOptions)` es **asíncrona**; la clave va en
  `apiOptions.key` o en `Cesium.GoogleMaps.defaultApiKey`. La firma cambió en versiones anteriores
  (antes era `(key, options)`): en el Sprint 1 se verifica contra la documentación de la 1.148.1 antes de codificar.
- Google cobra Photorealistic 3D Tiles por **root tileset request**. El tramo gratis es de **1.000 por mes** (SKU
  Enterprise), después USD 6 cada 1.000. Una misma sesión puede pedir tiles durante 3 horas sin volver a cobrar;
  recargar la página genera otra.
- Consecuencia de diseño: **1.000 visitas al mapa 3D por mes**. Por eso:
  - el 3D se carga recién al tocar **"Ver mapa 3D"** (antes se muestra una imagen fija del loteo);
  - un solo `Viewer` y un solo tileset por visita, nunca se recrean;
  - tope de cuota diario en Google Cloud (~30 por día) y alerta de presupuesto de USD 1;
  - si se llega al tope, el sitio muestra el plano 2D del loteo con los mismos colores e interacción.
- Términos de Google: mostrar el logo de Google Maps y las atribuciones (Cesium lo hace por defecto, no se oculta
  con CSS). Los lotes se dibujan desde el plano del agrimensor, no se calcan de los tiles.

---

## 3. Módulos y modelo de datos

```
usuarios ─┬─ roles: admin | arquitecto | ventas | cliente
          │
loteos ── manzanas ── lotes (geom Polygon 4326, superficie, precio, estado, financiación)
                        └── reservas (vence_el) · consultas/leads (origen, lote, fecha)
propiedades (venta | alquiler, fotos, ficha)
   └── contratos_alquiler (inquilino, índice, frecuencia, régimen) ── cobros · ajustes
clientes / contactos (clientes, contratistas, proveedores)
proyectos (cliente, lote o dirección, tipo, m², etapa actual)
   ├── etapas_honorarios ── cobros_honorarios
   ├── presupuestos ── versiones ── rubros ── items (unidad, cantidad, precio, moneda)
   ├── gastos (rubro, proveedor, monto, moneda, TC, comprobante)
   ├── certificados ── certificado_items (% avance por rubro)
   ├── tramites (plantilla, ente, estado, vence_el, tasa, documento)
   ├── planos ── versiones (archivo, formato, estado: borrador | visado | conforme a obra)
   │     └── planos_editor (JSON del editor, por piso)
   ├── libro_obra (orden de servicio | nota de pedido | visita) ── fotos (lat, lng, fecha)
   ├── pendientes
   └── eventos (línea de tiempo: se generan solos desde todo lo anterior)
indices (ICC, CAC, IPC, ICL por mes) · tipo_cambio (por fecha)
```

---

## 4. Sprints

Sprints de **2 semanas**. Cada uno termina con algo usable y una demo.

### Sprint 0 — Base del repo y sistema visual
- Monorepo con npm workspaces: `apps/web`, `apps/api`, `packages/shared`.
- Tokens de diseño del editor actual: fondo `#1a1a2e`, superficie `#16213e`, borde `#0f3460`, acento `#e94560`,
  campos `#0f2544`, lienzo blueprint `#fffef8` con grilla azul. Botones de 6 px de radio, pestañas con borde inferior.
- Componentes base: botón, campo, pestañas, tabla, chip de estado, tarjeta, barra lateral.
- Docker Compose con Postgres/PostGIS y MinIO. ESLint, Prettier, Vitest, GitHub Actions (lint + tests).
- **Listo cuando:** `npm run dev` levanta web y API y una página `/estilos` muestra todos los componentes.

### Sprint 1 — MVP mapa 3D del loteo
- Página del loteo en React; el mapa vive en un componente que carga Cesium 1.148.1 desde CDN solo al tocar "Ver mapa 3D".
- `Viewer` con `globe: false`, `baseLayer: false`, sin geocoder ni baseLayerPicker, con `skyAtmosphere`.
- Google Photorealistic 3D Tiles como única capa 3D; créditos de Google visibles.
- Animación inicial de 6–8 s desde vista satelital hasta toma oblicua tipo dron.
- Lotes desde `lotes.geojson` (2 manzanas × 12 lotes de 20 × 40 m, calle de 14 m, afueras de Gualeguaychú,
  coordenadas configurables): polígonos con `ClassificationType.CESIUM_3D_TILE`, bordes blancos `clampToGround`.
- Hover con resaltado y tooltip; clic con vuelo al lote y panel con ficha y "Consultar por WhatsApp" (número configurable).
- Leyenda con conteos por estado y botón "Ver todo el loteo".
- API key por `?key=` o `config.js` ignorado por git (`config.example.js` de muestra).
- README en español: Google Cloud paso a paso (proyecto, facturación, Map Tiles API, key restringida a la API y a
  los dominios, tope de cuota diario, alerta de USD 1) y DWG/DXF → GeoJSON con QGIS (georreferenciación y exportar en EPSG:4326).
- Se puede servir el build estático con `python3 -m http.server` además de `npm run dev`.
- **Listo cuando:** probado en el navegador — carga el 3D, los lotes se ven coloreados sobre el terreno, anda el
  hover, el clic vuela al lote y la animación inicial baja bien.

### Sprint 2 — API Node, login y admin de lotes
- API Fastify: `GET /api/loteos/:id/lotes.geojson` desde PostGIS, CRUD de loteos, manzanas y lotes.
- Login con sesión en cookie, roles, rate limit en login, CSRF en formularios.
- Panel: tabla de lotes con cambio de estado y precio (con historial), reservas con vencimiento.
- Registro de consultas: el botón de WhatsApp llama a `POST /api/leads` antes de abrir `wa.me`.
- Importar el GeoJSON exportado de QGIS desde el panel.
- **Listo cuando:** cambiar un lote en el panel se ve en el mapa público y cada consulta queda registrada.

### Sprint 3 — Editor de planos en React (restyling)
- Migrar el editor actual a componentes React con los mismos colores y formas, más prolijo (tipografía, espaciado, foco visible).
- Pisos, ambientes, muebles, rotación, deshacer, medidas, exportar PDF.
- Importar los JSON ya guardados (formato `version: 1`, `floors`, `elements`, `terrainW/H`, `costUsd`, `tcArs`) sin pérdidas.
- Guardar el plano en un proyecto, con versiones. Cálculo de superficie cubierta, FOS/FOT y costo estimado.
- **Listo cuando:** los planos guardados hoy se abren iguales en el editor nuevo y se guardan en el servidor.

### Sprint 4 — Proyectos, clientes y etapas
- Alta de proyecto (cliente, lote del loteo o dirección, tipo de obra, m²), contactos (clientes, contratistas, proveedores).
- Etapas del encargo con fechas; honorarios por etapa y registro de cobros.
- Línea de tiempo del proyecto que se arma sola con hitos, trámites, pagos y visitas.
- **Listo cuando:** un proyecto se carga completo y su línea de tiempo muestra los hitos.

### Sprint 5 — Presupuestos y cómputo
- Rubros e ítems (unidad, cantidad, precio unitario, materiales y mano de obra), plantillas de rubros.
- USD y pesos con tipo de cambio por fecha; actualización por índice ICC/CAC; versiones comparables.
- Presupuesto base generado desde el plano del editor (m² por ambiente).
- PDF para el cliente con el estilo del estudio; aprobación del cliente.
- **Listo cuando:** se emite un PDF y se comparan dos versiones del mismo presupuesto.

### Sprint 6 — Gastos y certificados
- Gastos asociados a proyecto y rubro, con proveedor y foto del comprobante.
- Tablero presupuestado contra real con desvío por rubro.
- Certificados de avance (% por rubro) con fotos de respaldo; cobro del certificado.
- **Listo cuando:** el tablero muestra el desvío por rubro y el saldo a cobrar.

### Sprint 7 — Trámites y biblioteca de planos
- Plantillas de trámites por municipio (Gualeguaychú primero) con estado, ente, fechas, tasas y documento adjunto.
- Avisos de vencimiento.
- Biblioteca de planos (PDF, DWG, DXF, imágenes) con versiones y estado (borrador, visado, conforme a obra); visor PDF.
- **Listo cuando:** cada trámite tiene estado, fecha y documento, y los planos muestran su historial de versiones.

### Sprint 8 — Seguimiento de obra en el celular
- Pantallas pensadas para el celular (PWA): visita de obra con fotos, ubicación y observaciones.
- Libro de obra digital: órdenes de servicio y notas de pedido numeradas, exportables a PDF.
- Lista de pendientes por proyecto.
- Portal del cliente: link privado de solo lectura con avance, fotos y pagos.
- **Listo cuando:** una visita cargada desde el celular aparece en la línea de tiempo y en el portal del cliente.

### Sprint 9 — Ventas y alquileres
- Fichas públicas de propiedades en venta y alquiler con fotos y consulta por WhatsApp.
- Contratos de alquiler: partes, índice (IPC, ICL u otro), frecuencia, régimen (Ley 27.551 o DNU 70/2023).
- Cálculo automático del próximo ajuste, cobros y avisos de vencimiento.
- **Listo cuando:** el ajuste del próximo período se calcula solo y se avisa.

### Sprint 10 — Salida a producción
- Deploy (web estática + API + Postgres gestionado + almacenamiento S3), dominio y HTTPS.
- Backups diarios con prueba de restauración, logs y monitoreo.
- Revisión de seguridad (permisos por rol, subida de archivos, headers, dependencias).
- Avisos por email y WhatsApp; métricas de uso del mapa 3D contra el cupo gratis.
- **Listo cuando:** el sitio está en el dominio con backups probados.

---

## 5. Estructura del repositorio

```
apps/
  web/            React + Vite (sitio público + panel)
    public/lotes.geojson, config.example.js
  api/            Fastify + Drizzle
packages/
  shared/         tipos y esquemas Zod compartidos
docs/             guías (Google Cloud, QGIS, despliegue)
docker-compose.yml
PLAN-DE-DESARROLLO.md
```

## 6. Riesgos

| Riesgo | Mitigación |
|---|---|
| Pasar el cupo gratis de Google (1.000 sesiones/mes). | Carga diferida, tope diario de cuota, alerta de USD 1, vista 2D de respaldo. |
| Google cambia precios o términos. | La capa 3D está aislada en un componente; se puede cambiar de proveedor sin tocar el resto. |
| La API de Cesium cambia entre versiones. | Versión fijada en el CDN; se actualiza a mano con prueba en el navegador. |
| Datos de clientes en un repo público. | Nunca datos reales en el repo; seeds con datos ficticios; secretos solo en `.env`. |
| Requisitos municipales que cambian. | Trámites como plantillas editables desde el panel, no en código. |

## 7. Fuentes

- CPAU, Manual del Ejercicio Profesional: https://mepau.cpau.org/Media/Default/pdf/capitulos/c02.pdf
- Guía "Usted y su arquitecto": https://cari.org.ar/archivo_historico_digital/pdf/cari-cpau/guia-usted-y-su-arquitecto.pdf
- Colegio de Arquitectos de Entre Ríos, Res. 2049/26: https://www.colegioarquitectos.org.ar/wp-content/uploads/2026/04/2049.26-aprueba-manual-procedimiento-honorarios.pdf
- Colegio de Arquitectos de Entre Ríos, Res. 2083/26: https://www.colegioarquitectos.org.ar/wp-content/uploads/2026/07/2083.26-actualizacion-honorarios-profesionales-.pdf
- Gualeguaychú, legajo a construir y permiso de obra: https://gualeguaychu.gov.ar/adjuntos/activa/tramitescatastrooprivadas/
- INDEC, Índice del Costo de la Construcción: https://www.indec.gob.ar/uploads/informesdeprensa/icc_10_26C96DA2A124.pdf
- Alquileres después del DNU 70/2023: https://www.iprofesional.com/realestate/461529-cuanto-aumentan-los-alquileres-en-agosto-y-que-contratos-tendran-una-actualizacion
- Cesium, `createGooglePhotorealistic3DTileset`: https://cesium.com/learn/cesiumjs/ref-doc/global.html?classFilter=google
- Cesium, novedades de diciembre 2026 (1.148.1): https://cesium.com/blog/2026/12/04/cesium-releases-in-december-2026/
- Google, precios de Maps Platform: https://developers.google.com/maps/billing-and-pricing/pricing
- Google, políticas de Map Tiles API: https://developers.google.com/maps/documentation/tile/policies
- Software para estudios: https://monograph.com/blog/project-delivery-software-architects
