-- Sprint 7: trámites (desde plantillas por municipio) y planos en PDF con versiones, colgados de un proyecto.

-- Lo que pide cada municipio o ente. Se edita desde el panel; los trámites copian la plantilla al crearse.
CREATE TABLE plantillas_tramite (
  id            serial PRIMARY KEY,
  revision      integer NOT NULL CHECK (revision > 0),
  municipio     text NOT NULL,
  nombre        text NOT NULL,
  ente          text NOT NULL,
  descripcion   text,
  requisitos    jsonb NOT NULL,
  vigencia_dias integer CHECK (vigencia_dias BETWEEN 1 AND 3650),
  activa        boolean NOT NULL
);

-- Requisitos, documentos e historial van en jsonb (se leen y guardan juntos; Zod los valida al leer).
CREATE TABLE tramites (
  id             serial PRIMARY KEY,
  proyecto_id    integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  plantilla_id   integer REFERENCES plantillas_tramite (id) ON DELETE SET NULL,
  revision       integer NOT NULL CHECK (revision > 0),
  municipio      text NOT NULL,
  nombre         text NOT NULL,
  ente           text NOT NULL,
  descripcion    text,
  vigencia_dias  integer,
  estado         text NOT NULL
                 CHECK (estado IN ('pendiente', 'presentado', 'observado', 'aprobado', 'rechazado', 'no_corresponde')),
  expediente     text,
  presentado_el  date,
  vence_el       date,
  resuelto_el    date,
  tasa_moneda    text CHECK (tasa_moneda IN ('USD', 'ARS')),
  tasa_monto     numeric CHECK (tasa_monto > 0),
  tasa_pagada_el date,
  requisitos     jsonb NOT NULL,
  documentos     jsonb NOT NULL,
  historial      jsonb NOT NULL,
  nota           text,
  creado_por     text NOT NULL,
  creado_el      timestamptz NOT NULL,
  CHECK ((tasa_moneda IS NULL) = (tasa_monto IS NULL))
);
CREATE INDEX tramites_proyecto ON tramites (proyecto_id);
-- Los avisos buscan los que tienen vencimiento y siguen abiertos.
CREATE INDEX tramites_vencimientos ON tramites (vence_el)
  WHERE vence_el IS NOT NULL AND estado NOT IN ('aprobado', 'rechazado', 'no_corresponde');

-- Cada plano con todas sus versiones (jsonb, de la primera a la última). Una versión no se borra ni se reemplaza.
CREATE TABLE planos (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  revision    integer NOT NULL CHECK (revision > 0),
  nombre      text NOT NULL,
  categoria   text NOT NULL
              CHECK (categoria IN ('municipal', 'arquitectura', 'estructura', 'sanitaria', 'electrica', 'gas', 'otro')),
  versiones   jsonb NOT NULL CHECK (jsonb_typeof(versiones) = 'array' AND jsonb_array_length(versiones) > 0),
  creado_por  text NOT NULL,
  creado_el   timestamptz NOT NULL
);
CREATE INDEX planos_proyecto ON planos (proyecto_id);
