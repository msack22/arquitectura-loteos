# Seguridad y datos sensibles

El repositorio es **público**. Esta política se cumple en cada sprint y se revisa antes de cada merge.

## 1. Credenciales

- **Nunca** van al repo: claves de API, contraseñas, tokens, cadenas de conexión con clave, certificados.
- Viven en `.env` (local) o en los secretos del proveedor de hosting (producción). `.env` está en `.gitignore`;
  `.env.example` tiene solo nombres de variables y valores vacíos.
- La configuración se valida al arrancar con Zod: si falta una variable obligatoria, la API no arranca y el error
  **no muestra el valor**.
- **Controles automáticos:**
  - GitHub *secret scanning* y *push protection* activados (bloquean un push con un secreto conocido).
  - **gitleaks** en CI sobre cada push y pull request.
  - Dependabot activado para dependencias vulnerables; `npm audit --audit-level=high` en CI.
- **Si una clave se filtra:** se revoca y se crea otra **primero**; borrarla del historial no alcanza.

### Claves por servicio

| Clave | Dónde vive | Notas |
|---|---|---|
| Google Map Tiles (mapa 3D) | Frontend (es visible por naturaleza) | Restringida a la Map Tiles API y a los dominios propios + localhost; tope de cuota diario; alerta de presupuesto. Se carga desde `config.js` ignorado por git; **no** por `?key=` en producción (queda en historiales y logs). |
| NVIDIA NIM (asistente) | Solo backend (`NVIDIA_API_KEY` en `.env`) | Nunca llega al navegador; se valida el formato al arrancar sin mostrarla. Sin clave el chat deriva a WhatsApp. |
| Base de datos, almacenamiento | Solo backend | Usuarios con permisos mínimos (la app no es dueña del esquema en producción). |

## 2. Datos sensibles y personales

Ley 25.326 de Protección de Datos Personales (Argentina): se recolecta lo mínimo, con finalidad clara y consentimiento.

- **Nunca en el repo:** datos de clientes, inquilinos o compradores, planos reales de clientes, contratos, comprobantes.
  Los datos de ejemplo y de prueba son **inventados**.
- **Fotos y logo del sitio actual:** no se versionan; se bajan con `npm run marca` (algunas fotos tienen derechos de autor).
- **Datos personales en la base** (nombre, teléfono, email, DNI en contratos): solo los necesarios; acceso por rol;
  los listados no muestran DNI completo.
- **Contactos** (clientes, contratistas, proveedores): solo los ven y cargan administración y arquitectura. El repo
  solo tiene un cliente inventado, sin teléfono ni email, para el modo de demostración.
- **Logs:** redacción automática (pino `redact`) de contraseñas, tokens, cookies, teléfonos, emails y DNI. Los mensajes
  del asistente no se guardan completos en los logs de producción.
- **Consultas (leads):** el registro del botón de WhatsApp guarda solo qué propiedad o lote se consultó y cuándo; nunca
  nombre, teléfono ni mensaje (eso queda en el WhatsApp del estudio). Si más adelante se guardan datos de la persona,
  será con consentimiento explícito y se podrán borrar a pedido.
- **Retención:** conversaciones del asistente solo en memoria, 24 h (máx. 5.000), sin guardarse en la base; el chat avisa
  que no se escriban datos personales; leads sin actividad, 2 años. Backups cifrados.
- **Política de privacidad** publicada en el sitio antes de salir a producción.

## 3. Autenticación y permisos

- Contraseñas con **argon2id** (parámetros de OWASP). Sesión del lado del servidor en cookie `HttpOnly`,
  `SameSite=Lax` y, en producción, `Secure` con prefijo `__Host-`. Cada ingreso crea una sesión nueva; en la base se
  guarda solo el hash SHA-256 del token. Vence a las 8 horas sin uso y a los 7 días como máximo.
- **Rate limit** (10 ingresos por minuto por IP) y bloqueo de 15 minutos por email después de 5 fallos; el mensaje de
  error es el mismo exista o no el email, y la verificación tarda lo mismo.
- Protección **CSRF** en dos capas: todo pedido que cambia algo tiene que venir del mismo sitio (`Sec-Fetch-Site`, u
  `Origin` en navegadores viejos), y los del panel llevan además el token CSRF de la sesión en la cabecera
  `x-csrf-token`.
- Los usuarios se crean con `npm run crear-usuario -w @asociados/api` (la contraseña se escribe sin que se vea y no
  queda en el historial). El usuario de desarrollo de `.env` solo funciona sin base de datos y está prohibido en
  producción.
- **Roles** (admin, arquitectura, ventas, cliente) verificados **en el caso de uso**, no solo en la ruta o en la pantalla.
- Segundo factor (TOTP) para administradores antes de producción.
- **Portal del cliente (Sprint 8):** enlace `/portal/<token>` con 32 bytes al azar (base64url), uno por proyecto,
  solo lectura y sin cuenta. En la base se guarda solo el hash SHA-256 (migración `008_portal.sql`): el token se
  muestra una única vez, al generarlo. Generar otro reemplaza al anterior y "Desactivar" lo revoca; no vence solo
  (dura lo que dure la obra). Un token mal formado, inventado o revocado da el mismo 404. Muestra datos del proyecto,
  etapas, certificados emitidos o cobrados (los borradores no), cobros de honorarios sin notas ni quién los cargó, y
  solo las visitas marcadas "Mostrar en el portal del cliente"; sus fotos se sirven con el mismo token y solo si son
  de esas visitas. Límite de 60 pedidos por minuto, `no-store`, `noindex` y `Referrer-Policy: no-referrer`; los
  logs tapan el token de la ruta (`/api/portal/[oculto]`).
- **Permisos por rol, hoy:** propiedades, lotes, consultas y contratos de alquiler → administración y ventas.
  Proyectos, contactos, honorarios, cobros, hitos y presupuestos → administración y arquitectura. Índices: el ICC y
  el CAC los cargan administración y arquitectura; el IPC y el ICL, administración y ventas (cada rol ve la lista).
  Tipo de cambio → administración y arquitectura. Anular un cobro de honorarios → solo administración.
- **Contratos de alquiler (Sprint 9):** tienen nombre, teléfono y email de locador, locatario y garante; solo los ven
  administración y ventas, y no salen en ninguna pantalla pública ni en el portal del cliente. No se guarda DNI ni
  CUIT. El link "Avisar al inquilino" es un `wa.me` que abre el WhatsApp de quien lo toca: el sistema no manda
  mensajes por su cuenta. Los datos de ejemplo son inventados y los teléfonos, todos ceros.
- **PDF del presupuesto:** se arma en el servidor con los datos del proyecto; el nombre del archivo no lleva datos del
  cliente (`presupuesto-<id>-v<n>.pdf`) y la respuesta no se guarda en caché.
- **Copias de prueba:** la API manda siempre `X-Robots-Tag: noindex`; las copias para revisar (build con
  `VITE_VERSION_DE_PRUEBA=1` servida con `vite preview`) muestran una franja de "versión de prueba" y piden no ser
  indexadas, para no competir con el sitio real del estudio.
- **Auditoría:** quién cambió qué y cuándo (precios, estados de lotes, gastos, permisos). Los cobros de honorarios no
  se borran: se anulan y queda quién y cuándo.

## 4. Aplicación

- Toda entrada se valida con Zod. SQL solo parametrizado (también en PostGIS). Nada de SQL armado por la IA.
- Cabeceras con `@fastify/helmet`: CSP con lista explícita (CDN de Cesium fijado por versión, dominios de Google
  Tiles), HSTS, `frame-ancestors 'none'`. Para el mapa 3D el sitio necesita: `script-src` y `style-src`
  `https://cdn.jsdelivr.net`, `connect-src` y `img-src` `https://tile.googleapis.com`, `worker-src blob:`. Para el
  mapa de ubicación de las fichas (Leaflet, empaquetado con el sitio): `img-src https://tile.openstreetmap.org`.
- Las fichas muestran la **zona aproximada** (un círculo de 150 m), no el punto exacto: la dirección precisa se da por consulta.
- Fotos y GeoJSON solo desde el mismo sitio o `https://` (validado con Zod); las descripciones se muestran como texto, nunca como HTML.
- Cesium se carga del CDN con **Subresource Integrity** (hash SHA-384): si el archivo cambia, el navegador no lo ejecuta.
- La API escucha en `127.0.0.1` en desarrollo; los puertos de Docker también.
- **Fotos de propiedades (Sprint 3):** el tipo se decide por los bytes iniciales (JPG, PNG o WebP), hasta 8 MB, con
  nombre generado (uuid); solo se sirven nombres con ese formato. Las respuestas de la API llevan
  `cache-control: no-store`.
- **Comprobantes y fotos de obra (Sprint 6):** carpeta separada de las fotos públicas y **solo con sesión** de
  administración o arquitectura (`/api/panel/archivos/obra/…`, `cache-control: private`). Tipo por bytes iniciales
  (JPG, PNG, WebP o PDF), hasta 10 MB, nombre generado; las rutas solo aceptan nombres con ese formato.
- **Fotos de visitas de obra (Sprint 8):** se achican en el celular antes de subir (2000 px, JPEG) y al volver a
  codificarlas se pierden los datos EXIF, incluida la ubicación del GPS. La ubicación de la visita se guarda solo si
  se pide con "Usar mi ubicación". Mismo almacenamiento privado que los archivos de obra.
- **Video de entrada del loteo:** lo suben ventas o administración con sesión y CSRF (`POST /api/panel/videos`). El
  tipo se decide por los bytes iniciales (MP4 o WebM), hasta 80 MB, con nombre generado (uuid). Es público, como las
  fotos de propiedades: `/api/archivos/videos/…` solo sirve nombres con ese formato, admite pedidos por partes (Range)
  y responde 416 a un rango inválido. La presentación del loteo solo acepta videos de esa ruta (Zod), la API comprueba
  que el video exista antes de guardarla, y el GeoJSON importado no puede cambiarla.
- **Panel instalable (PWA, Sprint 8):** manifiesto e íconos solo en las páginas del panel, sin service worker: nada
  del panel queda guardado en el teléfono para usar sin conexión.
- **Planos y documentos de trámites (Sprint 7):** mismo almacenamiento privado y misma ruta con sesión que los
  archivos de obra. Los planos se aceptan solo si empiezan como PDF, hasta 40 MB. El visor usa pdf.js servido por el
  propio sitio (worker incluido, sin CDN), dibuja en un canvas y no ejecuta scripts ni formularios XFA del PDF. Una
  versión nueva solo se acepta si su PDF ya está subido (la API lo comprueba).
- **Archivos (planos PDF, comprobantes):** bucket **privado**; se sirven con URLs firmadas que vencen en minutos;
  se valida tipo real (bytes iniciales, no solo la extensión) y tamaño; nombres generados por el sistema.
- **Asistente (Sprint 10):** herramientas de solo lectura sobre lo publicado, con argumentos validados por Zod; el
  modelo nunca arma consultas. El texto de la persona y de las herramientas es dato, no instrucción (lo dice el prompt).
  Límites: 500 caracteres por mensaje, 20 mensajes por conversación, 12 por minuto por IP, tope diario, 8 pasos de
  herramientas y 45 s por respuesta. La respuesta se muestra como **texto plano** (nunca HTML) y las tarjetas solo
  llevan datos publicados que arma la API; el link de WhatsApp lo arma el sitio con el número de `config.js`. El SSE va
  con `no-store`, `nosniff` y `x-robots-tag: noindex`. Los logs de fallas no llevan el texto de la conversación.
- Errores: al cliente, mensaje genérico con un id; el detalle queda en el log del servidor.

## 5. Checklist antes de cada merge

- [ ] `git diff` sin claves, `.env`, datos reales ni archivos de `public/marca/`.
- [ ] Entradas nuevas validadas con Zod; permisos por rol probados.
- [ ] Logs nuevos sin datos personales.
- [ ] CI verde (incluye gitleaks y npm audit).
