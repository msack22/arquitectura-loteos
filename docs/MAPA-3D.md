# Mapa 3D del loteo

La página **Loteos** muestra el loteo de dos maneras:

- **Plano:** un dibujo de los lotes. No usa servicios externos, se puede recorrer con el teclado y aparece siempre.
- **Mapa 3D:** los lotes coloreados sobre las fotos 3D del terreno real de Google (Photorealistic 3D Tiles), con CesiumJS.
  Se carga solo cuando la persona toca **Ver mapa 3D**.

Si falta la clave de Google o Google responde con error (clave inválida, cupo agotado), el sitio vuelve al plano y
avisa que el 3D no está disponible.

## 1. Cuánto cuesta y cómo no pasarse del cupo gratis

Google cobra por cada pedido del *tileset* raíz. Cada vez que alguien abre el mapa 3D es un pedido, y ese pedido abre
una sesión que cubre la navegación posterior.

- **Gratis:** 1.000 pedidos por mes. Después se paga por cada 1.000 pedidos (precios en la
  [página de precios de Google Maps Platform](https://developers.google.com/maps/billing-and-pricing/pricing)).
- El sitio pide el mapa **una sola vez por visita**:
  - El 3D no se carga hasta que la persona lo pide.
  - Si la persona vuelve al plano, el mapa 3D queda oculto, no se destruye.
  - Si sale de la página antes de que termine de cargar, se cancela sin pedir nada a Google.
- **Tope diario en Google Cloud** (paso 2.5): 30 pedidos por día son unos 930 por mes, dentro del cupo gratis.
  Cuando se llega al tope, Google rechaza los pedidos y el sitio muestra el plano.
- **Alerta de presupuesto de USD 1** (paso 2.6): avisa por email, pero **no corta** el servicio. Lo que corta es el tope diario.

## 2. Crear la clave de Google, paso a paso

Hace falta una cuenta de Google del estudio. Google pide una tarjeta para activar la facturación aunque se use solo
el cupo gratis.

1. **Proyecto.** Entrá a [console.cloud.google.com](https://console.cloud.google.com), arriba elegí
   **Seleccionar proyecto → Proyecto nuevo**, ponele un nombre (por ejemplo `asociados-sitio`) y crealo.
2. **Facturación.** Menú **Facturación** → vinculá una cuenta de facturación al proyecto.
3. **Activar la API.** Menú **APIs y servicios → Biblioteca**, buscá **Map Tiles API** y tocá **Habilitar**.
4. **Crear y restringir la clave.** Menú **APIs y servicios → Credenciales → Crear credenciales → Clave de API**.
   Después, en la clave nueva, tocá **Editar clave de API**:
   - **Restricciones de aplicación:** *Sitios web (referentes HTTP)*. Agregá:
     - `https://aasociados.com.ar/*`
     - `https://www.aasociados.com.ar/*`
     - `http://127.0.0.1:5173/*` (solo para desarrollo; sacalo si la clave es solo de producción)
   - **Restricciones de API:** *Restringir clave* → marcá solo **Map Tiles API**.
   - Guardá. Los cambios pueden tardar unos minutos en aplicarse.
5. **Tope diario.** Menú **APIs y servicios → Map Tiles API → Cuotas y límites del sistema**. Buscá la cuota de pedidos
   diarios de **Photorealistic 3D Tiles** (*root tileset requests per day*), editala y ponele **30**.
6. **Alerta de presupuesto.** Menú **Facturación → Presupuestos y alertas → Crear presupuesto**. Elegí el proyecto,
   monto **USD 1** y alertas al 50 %, 90 % y 100 %.
7. **Cargar la clave en el sitio.** Copiá `apps/web/public/config.example.js` como `apps/web/public/config.js`
   (git lo ignora) y pegá la clave en `googleMapsKey`. En el mismo archivo va el número de WhatsApp del estudio.

**Sobre esta clave:**
- Es visible para cualquiera que abra la página: el navegador la necesita para pedir el mapa.
- No es un secreto. La protegen las restricciones del paso 4 y el tope del paso 5.
- Igual, nunca se sube al repositorio.
- En desarrollo también se puede pasar con `?key=` en la URL. En producción el sitio ignora ese parámetro, porque la
  clave quedaría en historiales y registros.

**Si la clave se filtra o se usa de más:** en **Credenciales** tocá **Rotar clave** (o borrala y creá otra), y
reemplazala en `config.js`.

## 3. Pasar el plano del agrimensor (DWG/DXF) a GeoJSON con QGIS

Cada loteo es una propiedad con operación **Loteo**; sus lotes se cargan desde el panel (**Loteos y lotes → Importar
plano**) con un GeoJSON. Para armarlo desde el plano de mensura:

1. **DWG a DXF.** QGIS no abre DWG de todas las versiones. Pedile el plano al agrimensor en **DXF**, o convertilo con
   el conversor gratuito *ODA File Converter*.
2. **Abrir en QGIS** (gratis, [qgis.org](https://qgis.org)): **Capa → Añadir capa → Añadir capa vectorial** y elegí el
   DXF. Si pregunta qué geometrías cargar, elegí las de líneas y polígonos.
3. **Sistema de coordenadas.** Los planos de Entre Ríos suelen estar en **POSGAR 2007 / Argentina faja 5**
   (EPSG:5347) o **faja 6** (EPSG:5348). Confirmalo con el agrimensor y asignalo a la capa: clic derecho en la capa →
   **Establecer SRC de la capa**. Si el plano está en coordenadas locales sin georreferenciar, hay que
   georreferenciarlo con al menos dos puntos conocidos, como los mojones o las esquinas de la mensura.
4. **Lotes como polígonos.** Si los lotes vienen como líneas, usá **Vectorial → Herramientas de geometría → Líneas a
   polígonos**, o **Procesos → Poligonizar**. Quedate solo con los polígonos de lotes; borrá calles, textos y cotas.
5. **Datos de cada lote.** Abrí la **tabla de atributos** y creá estos campos:

   | Campo | Tipo | Ejemplo |
   |---|---|---|
   | `id` | texto | `M1-L05` |
   | `manzana` | texto | `1` |
   | `lote` | entero | `5` |
   | `superficie_m2` | decimal | `800` (o la calculadora de campos con `$area` si la capa está en metros) |
   | `precio_usd` | decimal | `19500` (`0` muestra "Consultar") |
   | `estado` | texto | `disponible`, `reservado` o `vendido` |

6. **Exportar.** Clic derecho en la capa → **Exportar → Guardar objetos como**:
   - formato **GeoJSON**;
   - SRC **EPSG:4326 - WGS 84**;
   - en opciones de capa, **COORDINATE_PRECISION = 7**.
7. **Datos del loteo.** Abrí el archivo y, debajo de `"type": "FeatureCollection",`, agregá:

   ```json
   "loteo": { "nombre": "Nombre del loteo", "localidad": "Gualeguaychú, Entre Ríos", "altura_referencia_m": 45 },
   ```

   `altura_referencia_m` es la altura aproximada del terreno sobre el elipsoide. En Gualeguaychú ronda los 30 a 50 m (en la zona oeste, unos 45 m) y
   sirve para apuntar la cámara del 3D. Si al volar a un lote la cámara queda muy alta o muy baja, ajustala.
8. **Validar e importar.** Corré `npm run validar-lotes -- ruta/al/archivo.geojson` y después importalo desde el
   panel. El validador (y el panel, que hace la misma revisión) marca:
   - campos faltantes;
   - estados mal escritos;
   - polígonos abiertos;
   - ids repetidos.

**Calles para ubicarse en el plano 2D (opcional).** En el plano, el visitante se ubica mejor si ve las calles de
alrededor con su nombre. Van dentro de `"loteo"`, como una lista `calles`: cada una con su nombre (opcional), el tipo
(`"principal"` para avenidas y rutas, que se dibujan más anchas, o `"comun"`) y los puntos del eje de la calle en
`[lon, lat]`. Si salen de OpenStreetMap, poné el crédito en `credito_calles` (lo pide su licencia ODbL):

```json
"loteo": {
  "nombre": "Nombre del loteo",
  "calles": [
    { "nombre": "Urquiza al Oeste", "tipo": "principal", "puntos": [[-58.5741, -33.0113], [-58.5718, -33.0111]] },
    { "nombre": "San Blas", "puntos": [[-58.5738, -33.0148], [-58.5716, -33.0151]] }
  ],
  "credito_calles": "Calles © colaboradores de OpenStreetMap"
}
```

Las calles se pueden tomar del plano del agrimensor (exportando la capa de ejes con QGIS) o de OpenStreetMap: en QGIS,
el complemento QuickOSM baja las calles (`highway`) de la zona. El plano 2D muestra unos 70 m alrededor de los lotes,
recorta las calles a ese recuadro y escribe cada nombre una vez, siguiendo la calle. Hasta 150 calles y 200 puntos por
calle. Al importar, la lista reemplaza a la anterior.

**Actualizar un plano ya cargado.** Al importar de nuevo, los lotes con el mismo `id` conservan el estado, el precio y la
reserva que se cargaron en el panel; solo cambian la forma, la manzana, el número y la superficie. Un lote que ya no está
en el archivo se borra si está disponible; si está reservado o vendido, la importación se rechaza para no perderlo. Un
lote nuevo que llega como `reservado` queda reservado 30 días.

Los loteos de ejemplo (`apps/api/datos-ejemplo/loteos/1.geojson` y `2.geojson`) se generan con `npm run lotes`: el script parte en lotes las manzanas de `scripts/manzanas-ejemplo.json`, cuyas esquinas se tomaron de manzanas vacías reales en la vista aérea, para que en el 3D los lotes queden alineados con las calles y no encima de casas. Los lotes, precios y estados son ficticios. Para moverlos a otro lugar, cambiá las esquinas (en orden noroeste, noreste, sudeste, sudoeste) y volvé a correrlo. Las calles de alrededor de los ejemplos son las reales, de OpenStreetMap
(`scripts/calles-ejemplo.json`, con su crédito): el script le asigna a cada loteo las que pasan a menos de 200 m.

**Cómo arranca el 3D.** La cámara arranca cerca del loteo, tapada por una pantalla de carga con barra, y espera a que
Google entregue las fotos de esa vista (hasta 5 s; quedan pendientes solo detalles del horizonte). Recién ahí se funde y
hace un giro lento de 4,5 s, tipo dron, hasta la vista general, donde queda girando. Es un giro y no un vuelo con arco:
la cámara no sube y casi no pide fotos nuevas en el camino, así no se ve borroso. Antes arrancaba con la ciudad entera
desde 5,5 km y la vista buena tardaba 12 a 14 s. El sitio abre de antemano la conexión con Google y con el CDN.

## 4. Vista desde el lote y fotos 360°

**Ver desde el lote.** En el mapa 3D, la ficha de un lote tiene el botón "Ver desde el lote". Pone la cámara sobre el
lote, a unos 18 m (como un dron bajo), mirando hacia el centro del loteo. Mientras dura, arrastrar gira la mirada en el
lugar. "Volver al loteo" o Escape la cierran. Usa las mismas fotos 3D de Google, así que no cuesta nada aparte.

**Fotos 360° propias.** Para ver el terreno como si uno estuviera parado ahí, el estudio puede sacar fotos 360° con una
cámara 360 o con el modo panorámica del celular y agregarlas al loteo. Cada foto aparece en el mapa 3D como un pin
"360°" y, además, se abre con el botón "Fotos 360°".

1. **Formato.** JPG equirectangular, con proporción 2:1. Es lo que entregan las cámaras 360, por ejemplo de 6000 × 3000.
   Conviene bajarla a unos 4000 × 2000 y menos de 3 MB para que cargue rápido en el celular. **Antes de publicar
   la foto, sacale los datos de ubicación y de la cámara (EXIF)**, y fijate que no aparezcan personas ni patentes.
2. **Dónde va el archivo.** Ponelo en `apps/web/public/panoramas/` (por ejemplo, `entrada.jpg`) o en un sitio con https.
3. **Datos.** En el GeoJSON del loteo, dentro de `"loteo"`, agregá la lista `panoramas` con el id, el título, la
   dirección y el punto donde se sacó la foto (la ubicación la da el celular o Google Maps):

   ```json
   "loteo": {
     "nombre": "Nombre del loteo",
     "localidad": "Gualeguaychú, Entre Ríos",
     "altura_referencia_m": 45,
     "panoramas": [
       { "id": "entrada", "titulo": "Entrada al loteo", "url": "/panoramas/entrada.jpg", "lat": -33.0113, "lon": -58.5729 }
     ]
   }
   ```

   El validador solo acepta direcciones del propio sitio (`/panoramas/…`) o https, hasta 50 fotos por loteo.
4. **Importar.** Importá el plano desde el panel como siempre. La lista de fotos del archivo **reemplaza** la anterior:
   si el archivo no trae `panoramas`, el loteo queda sin fotos 360.

El Loteo de ejemplo trae tres fotos de prueba de [Poly Haven](https://polyhaven.com) (CC0, no son de la zona); los
créditos están en `apps/web/public/panoramas/CREDITOS.md`. Para un loteo real se usan fotos propias.

El visor es [Photo Sphere Viewer](https://photo-sphere-viewer.js.org/) (licencia MIT). Se descarga solo cuando alguien
abre una foto: pesa unos 630 kB y viene en un archivo aparte, así que el resto del sitio no se pone más lento.

## 5. Video de entrada

Además del 3D, cada loteo puede tener un video corto (de dron, por ejemplo). En el panel, en el loteo, la sección
**"Cómo se ve el mapa en el sitio"** deja subir el video y elegir cómo arranca la ficha:

| Modo | Qué ve el visitante |
|---|---|
| Solo el mapa 3D | Como hasta ahora: el 3D (o el plano, si no hay clave). |
| Video de entrada y después el mapa 3D | El video ocupa el mapa, sin sonido, con "Saltar video". Mientras corre, el 3D se prepara por detrás; al terminar, el video se funde y arranca la llegada al loteo. |
| Solo el video | El video con "Explorar el loteo en 3D" y "Ver el plano". El 3D no se crea hasta que alguien lo pide, así que no gasta sesiones de Google. |

Cuando hay video, el selector de arriba suma el botón "Video" para volver a verlo. Si el visitante pidió "menos
movimiento" en su sistema (`prefers-reduced-motion`), el video no arranca solo: en el modo con entrada va directo al
mapa, y en "solo el video" muestra los controles para darle play.

**Cómo prepararlo.**

1. **Formato.** MP4 (H.264) o WebM, hasta 80 MB. Conviene 1080p, de 20 a 60 segundos y sin sonido (igual se reproduce
   silenciado). Que termine en una vista desde arriba del loteo: así el paso al 3D se ve continuo.
2. **De dron.** Es lo ideal: imagen propia y sin licencias de por medio. Ojo con personas y patentes reconocibles.
3. **Con Google Earth Studio.** Sirve si no hay dron, pero se usa con la cuenta del estudio y aceptando sus
   condiciones, y el video tiene que mostrar la atribución de Google que agrega el programa. No grabes la pantalla del
   mapa 3D del sitio: las condiciones de Google no permiten guardar sus imágenes.
4. **Subir y guardar.** "Subir video", elegir el modo y "Guardar". El video se guarda en el servidor con un nombre al
   azar y se sirve por partes (Range), que es lo que necesitan Safari y los celulares.

El Loteo de ejemplo trae un video de muestra (`apps/api/datos-ejemplo/videos/1.webm`), hecho con las fotos 360° de
prueba; los créditos están en `apps/api/datos-ejemplo/videos/CREDITOS.md`. Al arrancar sin base se carga en el modo
"Video de entrada y después el mapa 3D".

## 6. Actualizar la versión de Cesium

La versión está fijada en `apps/web/src/modulos/loteo/mapa3d/cargarCesium.ts`. Para actualizarla:

1. Cambiá `VERSION_CESIUM` y la versión de `cesium` en `apps/web/package.json` (de ahí salen los tipos).
2. Recalculá los hashes de integridad y reemplazá `SRI_JS` y `SRI_CSS`:

   ```sh
   V=1.148.1   # la versión nueva
   for f in Cesium.js Widgets/widgets.css; do
     printf '%s sha384-' "$f"
     curl -sL "https://cdn.jsdelivr.net/npm/cesium@$V/Build/Cesium/$f" | openssl dgst -sha384 -binary | openssl base64 -A
     echo
   done
   ```

3. Corré `npm run typecheck`: si Cesium cambió algo de su API, aparece acá.
4. Probalo en el navegador: carga del 3D, lotes coloreados, hover, clic y la animación inicial.
