-- Sprint 8: seguimiento de obra. Visitas (fotos y ubicación), libro de obra y pendientes, colgados de un proyecto.

CREATE TABLE visitas (
  id              serial PRIMARY KEY,
  proyecto_id     integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  revision        integer NOT NULL CHECK (revision > 0),
  fecha           date NOT NULL,
  observaciones   text NOT NULL,
  -- { lat, lon, precision_m } o null; jsonb validado con Zod al leer.
  ubicacion       jsonb,
  fotos           jsonb NOT NULL CHECK (jsonb_typeof(fotos) = 'array'),
  visible_cliente boolean NOT NULL,
  cargada_por     text NOT NULL,
  cargada_el      timestamptz NOT NULL
);
CREATE INDEX visitas_proyecto ON visitas (proyecto_id, fecha DESC);

-- Un asiento no se edita ni se borra: se anula y conserva su número (correlativo por proyecto y tipo).
CREATE TABLE asientos_obra (
  id             serial PRIMARY KEY,
  proyecto_id    integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  tipo           text NOT NULL CHECK (tipo IN ('orden_servicio', 'nota_pedido')),
  numero         integer NOT NULL CHECK (numero > 0),
  fecha          date NOT NULL,
  asunto         text NOT NULL,
  texto          text NOT NULL,
  emitido_por    text NOT NULL,
  emitido_el     timestamptz NOT NULL,
  anulado_por    text,
  anulado_el     timestamptz,
  anulado_motivo text,
  UNIQUE (proyecto_id, tipo, numero),
  CHECK ((anulado_el IS NULL) = (anulado_por IS NULL) AND (anulado_el IS NULL) = (anulado_motivo IS NULL))
);

CREATE TABLE pendientes (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  revision    integer NOT NULL CHECK (revision > 0),
  texto       text NOT NULL,
  responsable text,
  vence_el    date,
  hecho_el    date,
  hecho_por   text,
  creado_por  text NOT NULL,
  creado_el   timestamptz NOT NULL,
  CHECK ((hecho_el IS NULL) = (hecho_por IS NULL))
);
CREATE INDEX pendientes_proyecto ON pendientes (proyecto_id);
