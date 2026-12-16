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
| NVIDIA NIM (asistente) | Solo backend | Nunca llega al navegador. |
| Base de datos, almacenamiento | Solo backend | Usuarios con permisos mínimos (la app no es dueña del esquema en producción). |

## 2. Datos sensibles y personales

Ley 25.326 de Protección de Datos Personales (Argentina): se recolecta lo mínimo, con finalidad clara y consentimiento.

- **Nunca en el repo:** datos de clientes, inquilinos o compradores, planos reales de clientes, contratos, comprobantes.
  Los datos de ejemplo y de prueba son **inventados**.
- **Fotos y logo del sitio actual:** no se versionan; se bajan con `npm run marca` (algunas fotos tienen derechos de autor).
- **Datos personales en la base** (nombre, teléfono, email, DNI en contratos): solo los necesarios; acceso por rol;
  los listados no muestran DNI completo.
- **Logs:** redacción automática (pino `redact`) de contraseñas, tokens, cookies, teléfonos, emails y DNI. Los mensajes
  del asistente no se guardan completos en los logs de producción.
- **Consultas (leads):** se guardan solo con consentimiento explícito; se pueden borrar a pedido.
- **Retención:** conversaciones del asistente 30 días; leads sin actividad, 2 años. Backups cifrados.
- **Política de privacidad** publicada en el sitio antes de salir a producción.

## 3. Autenticación y permisos

- Contraseñas con **argon2id**. Sesión del lado del servidor en cookie `HttpOnly`, `Secure`, `SameSite=Lax`, que se
  regenera al iniciar sesión. Expira por inactividad.
- **Rate limit** y bloqueo temporal en el login; mensajes de error que no revelan si el email existe.
- Protección **CSRF** en formularios del panel.
- **Roles** (admin, arquitectura, ventas, cliente) verificados **en el caso de uso**, no solo en la ruta o en la pantalla.
- Segundo factor (TOTP) para administradores antes de producción.
- **Portal del cliente:** link con token al azar de 32 bytes, con vencimiento, revocable, solo lectura de su obra.
- **Auditoría:** quién cambió qué y cuándo (precios, estados de lotes, gastos, permisos).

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
- **Archivos (planos PDF, fotos, comprobantes):** bucket **privado**; se sirven con URLs firmadas que vencen en minutos;
  se valida tipo real (bytes iniciales, no solo la extensión) y tamaño; nombres generados por el sistema.
- **Asistente:** herramientas de solo lectura sobre datos publicados; el texto de la persona y de las herramientas es
  dato, no instrucción; límites por IP, sesión y día.
- Errores: al cliente, mensaje genérico con un id; el detalle queda en el log del servidor.

## 5. Checklist antes de cada merge

- [ ] `git diff` sin claves, `.env`, datos reales ni archivos de `public/marca/`.
- [ ] Entradas nuevas validadas con Zod; permisos por rol probados.
- [ ] Logs nuevos sin datos personales.
- [ ] CI verde (incluye gitleaks y npm audit).
