-- Sprint 3: usuarios y sesiones, propiedades, loteos con lotes (PostGIS), historial y consultas.
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE usuarios (
  id          serial PRIMARY KEY,
  email       text NOT NULL UNIQUE CHECK (email = lower(email)),
  nombre      text NOT NULL,
  rol         text NOT NULL CHECK (rol IN ('admin', 'arquitectura', 'ventas', 'cliente')),
  hash        text NOT NULL,
  activo      boolean NOT NULL DEFAULT true,
  creado_el   timestamptz NOT NULL DEFAULT now()
);

-- Del token de sesión solo se guarda su hash: quien lea la base no puede usar las sesiones.
CREATE TABLE sesiones (
  hash_token  text PRIMARY KEY,
  usuario_id  integer NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  csrf        text NOT NULL,
  creada_el   timestamptz NOT NULL,
  usada_el    timestamptz NOT NULL
);
CREATE INDEX sesiones_usuario ON sesiones (usuario_id);

-- Los campos de la ficha van en `datos` (jsonb, validados con Zod al entrar y al salir); se indexa lo que se filtra.
CREATE TABLE propiedades (
  id          serial PRIMARY KEY,
  slug        text NOT NULL,
  operacion   text NOT NULL,
  datos       jsonb NOT NULL,
  creada_el   timestamptz NOT NULL DEFAULT now(),
  actualizada_el timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX propiedades_operacion ON propiedades (operacion);

CREATE TABLE loteos (
  propiedad_id integer PRIMARY KEY REFERENCES propiedades (id) ON DELETE CASCADE,
  nombre       text NOT NULL,
  localidad    text NOT NULL,
  altura_referencia_m numeric NOT NULL DEFAULT 30
);

CREATE TABLE lotes (
  propiedad_id integer NOT NULL REFERENCES loteos (propiedad_id) ON DELETE CASCADE,
  id           text NOT NULL,
  manzana      text NOT NULL,
  numero       integer NOT NULL,
  superficie_m2 numeric NOT NULL CHECK (superficie_m2 > 0),
  precio_usd   numeric NOT NULL CHECK (precio_usd >= 0),
  estado       text NOT NULL CHECK (estado IN ('disponible', 'reservado', 'vendido')),
  reserva_vence_el date,
  geom         geometry (Polygon, 4326) NOT NULL,
  PRIMARY KEY (propiedad_id, id),
  CHECK ((estado = 'reservado') = (reserva_vence_el IS NOT NULL))
);
CREATE INDEX lotes_geom ON lotes USING gist (geom);

-- Auditoría de precios y estados: quién cambió qué y cuándo.
CREATE TABLE historial_lotes (
  id           bigserial PRIMARY KEY,
  propiedad_id integer NOT NULL,
  lote_id      text NOT NULL,
  fecha        timestamptz NOT NULL,
  usuario      text NOT NULL,
  campo        text NOT NULL,
  antes        text,
  despues      text
); -- Sin clave foránea a propósito: el historial queda aunque se borre el lote en una importación.
CREATE INDEX historial_lote ON historial_lotes (propiedad_id, lote_id, fecha DESC);

-- Consultas: qué se consultó y cuándo; sin datos de la persona.
CREATE TABLE consultas (
  id           serial PRIMARY KEY,
  fecha        timestamptz NOT NULL,
  origen       text NOT NULL,
  propiedad_id integer,
  lote_id      text
);
CREATE INDEX consultas_fecha ON consultas (fecha DESC);
