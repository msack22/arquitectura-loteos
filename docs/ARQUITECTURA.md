# Arquitectura

Guía de diseño para todo el código. Cada sprint se revisa contra este documento.

## 1. Estilo general: monolito modular con arquitectura hexagonal

Un solo backend (más simple de operar) dividido en **módulos por área de negocio**, cada uno con capas que solo
dependen hacia adentro:

```
apps/api/src/
  modulos/
    loteos/
      dominio/          entidades, reglas y errores del negocio (sin Fastify, sin SQL)
      aplicacion/       casos de uso + puertos (interfaces que el caso de uso necesita)
      infraestructura/  adaptadores: repositorios Postgres, almacenamiento S3, proveedores externos
      http/             rutas Fastify: validan con Zod, llaman a un caso de uso, devuelven DTOs
    propiedades/  proyectos/  presupuestos/  gastos/  tramites/  planos/  obra/  alquileres/  asistente/  auth/
  compartido/           eventos, errores base, reloj, transacciones, logger
  contenedor.ts         raíz de composición: acá (y solo acá) se crean las implementaciones y se conectan
  app.ts                arma Fastify con plugins y rutas
```

Reglas:

- `dominio` no importa nada de `infraestructura` ni de `http`.
- `aplicacion` conoce **interfaces** (puertos), nunca clases concretas de infraestructura.
- Un módulo no lee las tablas de otro: le pide datos por un caso de uso o reacciona a un evento.
- `packages/shared` tiene solo lo que comparten front y back: esquemas Zod de entrada y salida (DTOs), enums y
  funciones puras de presentación o cálculo (por ejemplo, `calcularPresupuesto`: el panel muestra los totales mientras
  se edita y la API recalcula siempre con la misma función, sin confiar en lo que manda el navegador).

## 2. Principios SOLID aplicados

| Principio | Cómo se aplica acá |
|---|---|
| **S** — Responsabilidad única | Una ruta solo traduce HTTP; un caso de uso hace una sola acción (`CambiarEstadoLote`, `RegistrarGasto`); un repositorio solo persiste. El cálculo de un ajuste de alquiler vive en su estrategia, no en el controlador ni en el repositorio. |
| **O** — Abierto/cerrado | Se agregan variantes sin tocar lo existente: un nuevo índice de ajuste es una nueva estrategia; un nuevo municipio es una **plantilla de trámites en datos**; un nuevo proveedor de IA o de almacenamiento es un nuevo adaptador. |
| **L** — Sustitución de Liskov | Todas las implementaciones de un puerto cumplen el mismo contrato y se prueban con la **misma suite de contrato** (por ejemplo, `RepositorioLotes` en Postgres y en memoria). |
| **I** — Segregación de interfaces | Puertos chicos según quien los usa: `LectorLotes` (sitio público, asistente) y `EditorLotes` (panel); `Almacenamiento` con `guardar` y `urlFirmada`, sin métodos que nadie usa. |
| **D** — Inversión de dependencias | Los casos de uso reciben sus puertos por constructor. `contenedor.ts` decide qué implementación usar según la configuración. Sin framework de inyección: es explícito y fácil de seguir. |

En el frontend:

- Componentes de presentación (sin datos) separados de los que obtienen datos.
- El acceso a la API está en **hooks por recurso** (`useLotes`, `usePresupuesto`), nunca `fetch` suelto en componentes.
- Los componentes del sistema visual reciben todo por props y no conocen el dominio.

## 3. Patrones de diseño (dónde y por qué)

| Patrón | Dónde | Por qué |
|---|---|---|
| **Repository** | Acceso a datos de cada módulo | Aísla SQL/PostGIS; permite probar casos de uso con repositorios en memoria. |
| **Strategy** | Ajustes de alquiler (IPC, ICL, porcentaje fijo); cálculo de honorarios por etapa; actualización de presupuestos (ICC, CAC o porcentaje) | Las reglas cambian y se agregan sin tocar el resto. |
| **State** (máquina de estados) | Estado del lote (disponible → reservado → vendido, con vencimiento de reserva); etapas del proyecto; estado de trámites | Las transiciones inválidas se rechazan en el dominio, no en la pantalla. |
| **Adapter** | NVIDIA vía LangChain, almacenamiento S3/MinIO, Google 3D Tiles, link de WhatsApp, índices INDEC/BCRA | Cada servicio externo queda detrás de un puerto propio. |
| **Factory** | Crear el proveedor de IA, el almacenamiento o el proveedor del mapa según la configuración | Un solo lugar decide; el resto no sabe cuál se usa. |
| **Chain of Responsibility** | Respaldo de IA: modelo principal → modelos alternativos → derivar a WhatsApp | Agrega o saca eslabones sin reescribir. |
| **Observer** (eventos de dominio) | `LoteReservado`, `GastoRegistrado`, `TramiteAprobado`, `VisitaRegistrada` → avisos y auditoría | Los módulos no se llaman entre sí; reaccionan a eventos. Bus en memoria al principio. |
| **Fuentes de la línea de tiempo** (Composite de lectura) | Puerto `FuenteLineaDeTiempo`: proyectos aporta alta, etapas y cobros; hitos, los suyos; presupuestos, envíos y respuestas; obra, certificados emitidos y cobrados; trámites, sus cambios de estado y vencimientos; planos, versiones y visados; visitas (Sprint 8) suman su fuente en `contenedor.ts` | La línea de tiempo **no se guarda**: se arma cada vez desde los datos. Si se corrige una fecha, la línea se corrige sola, y no hay dos copias que se desincronicen. (Decidido en el Sprint 4; antes figuraba como consumidor de eventos.) |
| **Bloqueo optimista** | Lotes (compara los valores leídos) y proyectos (columna `version`) | Dos personas editando a la vez: el segundo cambio no pisa al primero, recibe 409 y recarga. |
| **Facade** | `Asistente` (oculta LangChain y herramientas); `Mapa3D` en el front (oculta Cesium) | El resto del sistema usa una interfaz simple y estable. |
| **Documento por versión** | Versiones de presupuesto: rubros e ítems en jsonb, con referencias estables | Se leen y guardan siempre juntos; una versión enviada no cambia. Las referencias permiten comparar versiones y asociar gastos (Sprint 6) aunque cambie el nombre del rubro. |
| **Puertos entre módulos** | `obra` lee presupuestos (`ConsultaPresupuestos`), proveedores (`DirectorioProveedores`) y tipos de cambio por puertos propios; `contenedor.ts` los conecta con adaptadores | `obra` no importa otro módulo: si presupuestos cambia por dentro, solo cambia el adaptador. |
| **Plantilla copiada (Prototype)** | Trámites: cada uno copia su plantilla del municipio al crearse | Si el municipio cambia un requisito, se edita la plantilla y los trámites ya presentados no cambian. |
| **Plantilla de PDF** | `compartido/pdfMarca.ts`: encabezado, colores, formatos y pie del estudio, usados por presupuestos y certificados | Todos los documentos se ven iguales y la marca se cambia en un solo lugar. |
| **Unit of Work** | Casos de uso que tocan varias tablas (certificado + ítems) | Todo o nada en una transacción. |
| **DTO + validación en el borde** | Esquemas Zod en `packages/shared` | Lo que entra y sale se valida una vez y se tipa en ambos lados. |
| **Compound components** | `Pestanas`, `Tabla`, `Buscador` en el front | Componentes flexibles sin props infinitas. |

**Sin sobre-ingeniería (YAGNI):** un patrón entra cuando hay variación real o un servicio externo. Un CRUD simple
del panel no necesita estrategia ni eventos.

## 4. Pruebas

- **Dominio y casos de uso:** pruebas unitarias con repositorios en memoria (rápidas, sin base).
- **Repositorios:** pruebas de contrato contra Postgres + PostGIS real (en CI con un contenedor de servicio).
- **HTTP:** `app.inject()` de Fastify, incluidos los permisos por rol y las respuestas de error.
- **Front:** Testing Library sobre comportamiento (lo que ve y hace la persona), no sobre detalles internos.
- **Asistente:** set de preguntas de evaluación (ver `docs/prompts/asistente-de-busqueda.md`).
