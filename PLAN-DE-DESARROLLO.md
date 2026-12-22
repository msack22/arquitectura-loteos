# Plan de desarrollo

Renovación del sitio de **Asociados** (https://www.aasociados.com.ar/), estudio de arquitectura e ingeniería de Gualeguaychú
que además comercializa loteos, ventas y alquileres, más un panel interno para gestionar todo.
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
| Estilos | CSS con variables (tokens) y CSS Modules. Sitio público con la identidad del rediseño V1: bordó `#8a020a`, grises `#2b2b2b` / `#959595`, fondos `#ffffff` / `#f5f5f4`, bordes `#e7e5e4`, tipografía Montserrat, esquinas rectas. Panel con Roboto y **tema claro y oscuro**. | Rediseño V1 pedido por el estudio (diciembre de 2026), con sus fotos. |
| Backend | Node.js 22 LTS + Fastify + TypeScript, validación con Zod | Lo pedido (Node). Fastify es rápido, tipado y con buen ecosistema de plugins (cookies, multipart, rate limit). |
| Base de datos | PostgreSQL 16 + PostGIS | Los lotes son polígonos: PostGIS los guarda y los devuelve como GeoJSON (`ST_AsGeoJSON`). |
| Acceso a datos | `pg` con SQL parametrizado y migraciones SQL numeradas (`apps/api/migraciones`) | Decidido en el Sprint 3: las consultas de PostGIS son SQL igual, y los repositorios ya aíslan el acceso a datos; un ORM sumaba una dependencia sin ahorrar código. Lo que sale de la base se valida con Zod. |
| Archivos (planos en PDF, fotos, comprobantes) | Almacenamiento S3 compatible (MinIO en local, Cloudflare R2 o S3 en producción), URLs firmadas | Los planos pesan; no van en la base. |
| Autenticación | Email + contraseña (argon2), sesión en cookie `httpOnly` + `SameSite=Lax`, roles | Simple y seguro. Sin tokens en `localStorage`. |
| Mapa 3D | CesiumJS **1.148.1** por CDN (versión fijada) + Google Photorealistic 3D Tiles. Sin Cesium ion. | Requisito. Última versión publicada (diciembre 2026). |
| Arquitectura | Monolito modular con arquitectura hexagonal, principios SOLID y patrones de diseño donde hay variación real. Detalle en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md). | Módulos independientes que se prueban sin base de datos; cambiar un proveedor externo no toca el negocio. |
| Monorepo | npm workspaces: `apps/web`, `apps/api`, `packages/shared` (tipos y esquemas Zod compartidos) | Un solo repo, tipos compartidos entre front y back. |
| Infra local | Docker Compose: Postgres/PostGIS + MinIO | `docker compose up` y listo. |

**Cambio respecto del pedido original del mapa:** la "Fase 2" pedía backend en Go; se hace en **Node.js** como pediste para todo el proyecto. El resto del pedido (Postgres + PostGIS, admin con login, registro de leads) se mantiene.

**Seguridad y datos sensibles:** el repo es público. Ninguna API key, contraseña, dato de clientes ni plano real va al repo; las fotos con derechos de autor tampoco. Las claves viven en `.env` / `config.js` ignorados por git, con archivos `.example` de muestra. Controles automáticos (secret scanning, push protection, gitleaks, Dependabot, npm audit) y reglas de autenticación, permisos, archivos y logs en [docs/SEGURIDAD.md](docs/SEGURIDAD.md).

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
   ├── planos ── versiones (PDF adjunto, estado: borrador | visado | conforme a obra)
   ├── libro_obra (orden de servicio | nota de pedido | visita) ── fotos (lat, lng, fecha)
   ├── pendientes
   └── eventos (línea de tiempo: se generan solos desde todo lo anterior)
indices (ICC, CAC, IPC, ICL por mes) · tipo_cambio (por fecha)
```

---

## 4. Sprints

Sprints de **2 semanas** (12 en total). Cada uno termina con algo usable y una demo.

**Definición de terminado (vale para todos los sprints):**
- Respeta [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): capas, puertos e inversión de dependencias; patrones solo donde hay variación real.
- Cumple el checklist de [docs/SEGURIDAD.md](docs/SEGURIDAD.md): sin credenciales ni datos reales, entradas validadas, permisos por rol probados, logs sin datos personales.
- Pruebas de dominio, casos de uso y rutas; CI verde (lint, formato, tipos, tests, build, gitleaks, npm audit).

### Sprint 0 — Base del repo, arquitectura y sistema visual de la marca
- Monorepo con npm workspaces: `apps/web`, `apps/api`, `packages/shared`.
- Esqueleto hexagonal de la API: `modulos/`, `compartido/`, raíz de composición `contenedor.ts`, primer módulo
  (`salud`) con su puerto y adaptador como ejemplo a seguir.
- Seguridad de base: configuración validada con Zod, helmet, rate limit, logs con redacción de datos sensibles,
  API en `127.0.0.1`, gitleaks y npm audit en CI, Dependabot.
- Tokens de la marca actual (rojo `#b30d09`, grises, Roboto) y tema claro y oscuro para el panel. (El rediseño V1 los cambió por bordó y Montserrat en el sitio público.)
- Componentes nuevos: botones redondeados, buscador, tarjetas de propiedad, pestañas tipo píldora, tablas, chips de estado, barra lateral.
- Logo y fotos del sitio actual: script `npm run marca` que los baja a una carpeta ignorada por git (no se redistribuyen en el repo público).
- Docker Compose con Postgres/PostGIS y MinIO (puertos solo en `127.0.0.1`). ESLint, Prettier, Vitest, GitHub Actions.
- **Listo cuando:** `npm run dev` levanta web y API y `/estilos` muestra los componentes en los dos temas.

### Sprint 1 — MVP mapa 3D del loteo
- Página del loteo en React; el mapa carga Cesium 1.148.1 desde CDN solo al tocar "Ver mapa 3D".
- `Viewer` con `globe: false`, `baseLayer: false`, sin geocoder ni baseLayerPicker, con `skyAtmosphere`.
- Google Photorealistic 3D Tiles como única capa 3D; créditos de Google visibles.
- Animación inicial tipo dron (desde dic. 2026: pantalla de carga hasta que la vista está nítida y giro de 4,5 s cerca del loteo, en lugar de bajar desde la vista de la ciudad).
- Plano 2D con las calles de alrededor y sus nombres (dic. 2026), del plano del agrimensor u OpenStreetMap (con su
  crédito). Ver docs/MAPA-3D.md §3.
- Video de entrada opcional por loteo (dic. 2026): en el panel se sube un MP4/WebM y se elige "solo el 3D", "video y
  después el 3D" (el 3D se prepara detrás del video) o "solo el video" (el 3D se crea al pedirlo). Ver docs/MAPA-3D.md §5.
- Lotes desde `lotes.geojson` (2 manzanas × 12 lotes de 20 × 40 m, calle de 14 m, afueras de Gualeguaychú,
  coordenadas configurables): polígonos con `ClassificationType.CESIUM_3D_TILE`, bordes blancos `clampToGround`.
- Hover con resaltado y tooltip; clic con vuelo al lote y panel con ficha y "Consultar por WhatsApp" (número configurable).
- Leyenda con conteos por estado y botón "Ver todo el loteo". Tabla de lotes debajo del mapa (como la ficha actual).
- API key desde `config.js` ignorado por git (`config.example.js` de muestra); `?key=` solo en desarrollo local.
- README en español: Google Cloud paso a paso y DWG/DXF → GeoJSON con QGIS.
- **Listo cuando:** probado en el navegador — carga el 3D, los lotes se ven coloreados sobre el terreno, anda el
  hover, el clic vuela al lote y la animación inicial baja bien.

### Sprint 2 — Sitio público renovado
- Inicio, Venta, Alquileres, Loteos, Arquitectura e Ingeniería y Quiénes somos, con el contenido y las imágenes del
  sitio actual en componentes nuevos.
- Buscador (operación, tipo, zona), listados con filtros, ficha de propiedad con galería, datos, mapa y consulta.
- Pensado primero para el celular; mismas URLs o redirecciones desde las actuales.
- **Listo cuando:** todas las secciones del sitio actual existen en el nuevo y se ven bien en el celular.

### Sprint 3 — API Node, login y carga de propiedades
- API Fastify: loteos, manzanas y lotes (GeoJSON desde PostGIS), propiedades en venta y alquiler con fotos.
- Login con sesión en cookie, roles, rate limit en login, CSRF en formularios.
- Panel: lotes con cambio de estado y precio (con historial), reservas con vencimiento, alta de propiedades.
- Registro de consultas: el botón de WhatsApp llama a `POST /api/consultas` antes de abrir `wa.me`. Se guarda qué se
  consultó y cuándo, sin datos de la persona (la conversación sigue en WhatsApp).
- Importar el GeoJSON exportado de QGIS.
- **Listo cuando:** lo que se carga en el panel aparece en el sitio público y cada consulta queda registrada.
- **Hecho:** API con módulos `auth`, `propiedades`, `loteos`, `consultas` y `archivos` (fotos en disco; S3/R2 en el
  Sprint 7). Cada repositorio tiene versión en memoria (desarrollo sin Docker) y en Postgres/PostGIS, probadas con la
  misma suite de contrato (la de PostGIS corre en CI). Panel en `/panel` con tema claro y oscuro: propiedades con fotos,
  lotes con estado, reserva, precio e historial, importación del plano y consultas. Una reserva vencida vuelve sola a
  disponible.

### Sprint 4 — Proyectos, clientes y etapas
- Alta de proyecto (cliente, lote del loteo o dirección, tipo de obra, m²), contactos (clientes, contratistas, proveedores).
- Etapas del encargo con fechas; honorarios por etapa y registro de cobros.
- Línea de tiempo del proyecto que se arma sola con hitos, trámites, pagos y visitas.
- **Listo cuando:** un proyecto se carga completo y su línea de tiempo muestra los hitos.
- **Hecho:** módulos `contactos` y `proyectos` (migración `002_proyectos.sql`). Las seis etapas del encargo con una
  máquina de estados (pendiente, en curso, terminada; se puede reabrir) y fechas reales que no pueden ser futuras.
  Honorario por etapa como monto fijo o porcentaje del total (estrategias); los cobros no pueden superar el saldo ni
  cambiar de moneda, y se anulan sin borrarse. Bloqueo optimista con `version` (409 si otra persona guardó antes).
  La línea de tiempo se arma desde fuentes (proyecto, hitos), no se guarda; trámites y visitas sumarán la suya.
  Panel: Proyectos, Contactos y la pantalla del proyecto, visibles según el rol.

### Sprint 5 — Presupuestos y cómputo
- Rubros e ítems (unidad, cantidad, precio unitario, materiales y mano de obra), plantillas de rubros.
- USD y pesos con tipo de cambio por fecha; actualización por índice ICC/CAC; versiones comparables.
- PDF para el cliente con el estilo del estudio; aprobación del cliente.
- **Listo cuando:** se emite un PDF y se comparan dos versiones del mismo presupuesto.
- **Hecho:** módulos `presupuestos` e `indices` (migración `003_presupuestos.sql`). Cada versión es un documento
  (rubros e ítems en jsonb, validados al leer) con referencias estables para compararla con otras y, en el Sprint 6,
  asociar gastos a rubros. Plantilla "Vivienda" con 15 rubros habituales. Estados: borrador → enviado (queda fija) →
  aprobado o rechazado. Versión nueva copiando otra, sin cambios o actualizada por ICC, CAC o porcentaje
  (estrategias; el ICC y el CAC solo para pesos). Índices por mes y tipo de cambio por día se cargan en el panel.
  PDF con la marca del estudio (pdfkit) y comparación por rubro e ítem. Los envíos y respuestas aparecen en la línea
  de tiempo del proyecto (una fuente más).

### Sprint 6 — Gastos y certificados
- Gastos asociados a proyecto y rubro, con proveedor y foto del comprobante.
- Tablero presupuestado contra real con desvío por rubro.
- Certificados de avance (% por rubro) con fotos de respaldo; cobro del certificado.
- **Listo cuando:** el tablero muestra el desvío por rubro y el saldo a cobrar.
- **Hecho:** módulo `obra` (migración `004_obra.sql`) sobre la versión **aprobada** del presupuesto. Gastos con fecha,
  rubro (referencia estable de la versión), proveedor de Contactos, moneda y comprobante (foto o PDF privado); si la
  moneda no es la del presupuesto se guarda el tipo de cambio del día. Los gastos no se borran: se anulan con motivo.
  Tablero por rubro: presupuestado (costo directo + IVA) contra gastado, desvío, porcentaje consumido y avance
  certificado. Certificados de avance por rubro (porcentaje acumulado; se cobra lo que avanzó desde el anterior) con
  fotos y observaciones; estados borrador → emitido → cobrado, PDF con la marca del estudio, y emitidos y cobrados en
  la línea de tiempo del proyecto (otra fuente).

### Sprint 7 — Trámites y planos en PDF
- Plantillas de trámites por municipio (Gualeguaychú primero) con estado, ente, fechas, tasas y documento adjunto.
- Avisos de vencimiento.
- Planos: se adjuntan los **PDF** que ya tiene el estudio, con versiones y estado (borrador, visado, conforme a obra),
  y se ven en el navegador (visor con zoom, páginas y descarga). No hay herramienta para dibujar planos.
- **Listo cuando:** se adjunta un PDF, se ve sin descargarlo y queda su historial de versiones.
- **Hecho:** módulos `tramites` y `planos` (migración `005_tramites_planos.sql`). Plantillas por municipio editables
  desde el panel (las de Gualeguaychú se cargan con un botón como punto de partida); cada trámite copia su plantilla
  y tiene estado (pendiente → presentado → observado → aprobado, rechazado o no corresponde, con historial),
  expediente, vencimiento, tasa, requisitos y documentos privados. Avisos: los abiertos vencidos o que vencen en 15
  días se listan en Trámites y se cuentan en el menú (por ahora en el panel; mail o WhatsApp más adelante). Planos:
  PDF de hasta 40 MB con versiones que nunca se reemplazan, estados borrador → visado (fecha del sello) → conforme a
  obra (solo la última) y visor en el navegador con pdf.js (páginas, zoom y descarga). Trámites y planos suman su
  fuente a la línea de tiempo.

### Rediseño V1 del sitio público (entre los sprints 7 y 8)
- El estudio pidió renovar el sitio con la propuesta "Estudios Asociados V1": portada editorial, paleta bordó,
  grises y blanco, Montserrat, mucho blanco y fotos grandes.
- **Hecho:** portada con las secciones de la V1 (barra superior, encabezado fijo, portada, presentación, áreas de
  trabajo, propiedades destacadas con filtro por operación y tipo, cifras, proyectos, quiénes somos, contacto y
  pie); el filtro y las tarjetas usan las propiedades reales del panel, no las de la maqueta. El resto de las
  páginas toma el mismo lenguaje (encabezado de página, tarjetas, botones), con las mismas URLs. Menú de
  hamburguesa y botón fijo de contacto en el celular. Los datos de contacto del pie (mail, teléfono, dirección)
  se cargan en `config.js`, fuera de git. El panel conserva Roboto y su tema claro y oscuro; solo toma el bordó.
- Pendiente con el estudio: subir el tamaño de los textos chicos y oscurecer el gris de los párrafos para que se
  lean mejor (lo dejamos fiel a la V1 por ahora), y sumar fotos propias de obras, loteos y del estudio.

### Sprint 8 — Seguimiento de obra en el celular
- Pantallas pensadas para el celular (PWA): visita de obra con fotos, ubicación y observaciones.
- Libro de obra digital: órdenes de servicio y notas de pedido numeradas, exportables a PDF.
- Lista de pendientes por proyecto.
- Portal del cliente: link privado de solo lectura con avance, fotos y pagos.
- **Listo cuando:** una visita cargada desde el celular aparece en la línea de tiempo y en el portal del cliente.
- **Hecho:** módulos `seguimiento` y `portal` (migraciones `007_seguimiento.sql` y `008_portal.sql`). Visita de obra
  pensada para el celular: fecha, observaciones, fotos con la cámara (se achican y pierden el EXIF antes de subir),
  ubicación del teléfono y si se muestra al cliente. Libro de obra con órdenes de servicio y notas de pedido
  numeradas por proyecto, que no se editan: se anulan con motivo; PDF con las dos secciones. Pendientes con
  responsable, fecha y atrasados marcados. Las tres cosas suman su fuente a la línea de tiempo. Portal del cliente:
  enlace privado por proyecto (se genera, reemplaza o desactiva desde la ficha) con etapas, avance según el último
  certificado, visitas con fotos y pagos, sin datos internos. El panel se instala en el celular como app (manifiesto
  e íconos, sin service worker a propósito).

### Sprint 9 — Contratos de alquiler
- Contratos de alquiler: partes, índice (IPC, ICL u otro), frecuencia, régimen (Ley 27.551 o DNU 70/2023).
- Cálculo automático del próximo ajuste, cobros y avisos de vencimiento.
- **Listo cuando:** el ajuste del próximo período se calcula solo y se avisa.
- **Hecho:** módulo `alquileres` (migración `009_alquileres.sql`). Contrato con inmueble (y la propiedad publicada,
  si está), locador, locatario y garante, plazo, moneda, monto inicial, día de pago, régimen y ajuste: ICL, IPC,
  porcentaje fijo o sin ajuste, cada 1 a 12 meses. Con la Ley 27.551 el ajuste es anual por ICL (se valida). El
  cuadro de ajustes se calcula solo: coeficiente = índice(mes del ajuste − atraso) / índice(mes del ajuste anterior −
  atraso), redondeado al peso. El atraso sugerido es 2 meses para el IPC (sale a mitad del mes siguiente) y 0 para el
  ICL, que se carga con el valor del día 1 de cada mes. Si falta un valor, el tramo queda "sin calcular" y el aviso
  dice cuál cargar. Cobros: uno por mes de contrato, con su monto tal como se cobró. Avisos en el panel (con contador
  en el menú): ajuste en los próximos 30 días con el monto nuevo y un WhatsApp armado para el inquilino, índice que
  falta, cobros atrasados y fin de contrato en los próximos 90 días. Rescisión con fecha y motivo; un contrato con
  cobros no se borra. El IPC y el ICL los cargan administración y ventas en Índices; el ICC y el CAC siguen siendo de
  arquitectura. Los avisos por email y WhatsApp automáticos quedan para el Sprint 11.

### Sprint 10 — Asistente de búsqueda (chatbot)
- Chat flotante en el sitio público para encontrar lotes, terrenos, casas en venta y alquileres, que deriva a WhatsApp.
- Backend Node con **LangChain.js** (gratis, código abierto) y herramientas de búsqueda de solo lectura validadas con Zod;
  respuesta en streaming.
- Modelo: **NVIDIA NIM** gratuito (el mismo de Servicio Integral), vía `ChatOpenAI` apuntando a la API de NVIDIA, con
  lista de modelos de respaldo y derivación a WhatsApp si no responde. Configurable por variables de entorno.
- Antes de producción: confirmar que los términos de NVIDIA permiten el uso público (el acceso gratis es para
  prototipos) o pasar a un endpoint pago.
- Resalta en el mapa los lotes que menciona; nunca inventa precios ni disponibilidad.
- Prompt completo: [docs/prompts/asistente-de-busqueda.md](docs/prompts/asistente-de-busqueda.md).
- **Listo cuando:** pasa el set de 30 preguntas de evaluación sin datos inventados y cada conversación termina con un link de WhatsApp.
- **Hecho:** módulo `asistente` y `POST /api/chat` (SSE: `texto`, `propiedades`, `lotes`, `whatsapp`, `fin`, `error`).
  Herramientas de solo lectura `buscar_propiedades`, `buscar_lotes`, `ver_propiedad` y `comparar` sobre lo publicado
  (nunca lo vendido o alquilado; una reserva vencida cuenta como disponible). Todo LangChain queda en
  `infraestructura/langchain.ts` detrás del puerto `ModeloAsistente`; lista de modelos de respaldo, corte a los
  45 s y 8 pasos, filtro de `<think>`, tope diario, 20 mensajes por conversación y 12 por minuto por IP. Sin clave, o
  si todo falla, el chat deriva a WhatsApp. Chat flotante en todas las páginas públicas (texto plano, tarjetas con
  "Ver ficha", "Seguir por WhatsApp", aviso de privacidad, pantalla completa en el celular) y el mapa del loteo elige
  el primer lote que nombra el asistente sin abrir el 3D. Set de 30 preguntas en `apps/api/evaluacion/asistente.json`
  con `npm run evaluar-asistente -w @asociados/api` (revisa que cada precio y superficie salga de las herramientas) y
  prueba corta por modelo con `npm run probar-modelos -w @asociados/api`.
  **Cambios respecto del prompt:** ciclo propio sobre `bindTools` en lugar de `createAgent` (controla pasos, tiempo y
  texto, y se prueba sin red; no hace falta el paquete `langchain`); conversaciones en memoria por 24 h (sin texto en
  la base hasta tener la política de privacidad); `cerca_de` (puntos de referencia), `info_loteo` y
  `registrar_interes` quedan para cuando el panel cargue esos datos. **Pendiente:** correr la evaluación con la clave
  de NVIDIA y revisar sus términos antes del Sprint 11.

### Sprint 11 — Salida a producción
- Deploy (web estática + API + Postgres gestionado + almacenamiento S3), dominio y HTTPS, redirecciones desde las URLs actuales.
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
  api/            Fastify + pg (PostGIS); datos-ejemplo/, migraciones/
packages/
  shared/         tipos y esquemas Zod compartidos
docs/             guías (Google Cloud, QGIS, despliegue)
docker-compose.yml
PLAN-DE-DESARROLLO.md
```

## 6. Riesgos

| Riesgo | Mitigación |
|---|---|
| La API gratis de NVIDIA no permite uso en producción, se cae o limita (≈40 consultas/min). | Modelos de respaldo, derivación a WhatsApp, y revisión de términos antes del Sprint 11; el modelo se cambia por variables de entorno. |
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
- NVIDIA NIM, acceso gratuito: https://build.nvidia.com
- LangChain.js v1, `createAgent`: https://docs.langchain.com/oss/javascript/migrate/langchain-v1
