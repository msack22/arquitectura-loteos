-- Sprint 5: índices (ICC, CAC), tipos de cambio y presupuestos con versiones.

-- Valores mensuales de cada serie. Los carga el estudio a mano desde el panel (INDEC, Cámara Argentina de la
-- Construcción); más adelante pueden llegar por un adaptador.
CREATE TABLE indices (
  serie       text NOT NULL CHECK (serie IN ('ICC', 'CAC')),
  periodo     char(7) NOT NULL CHECK (periodo ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  valor       numeric NOT NULL CHECK (valor > 0),
  cargado_por text NOT NULL,
  cargado_el  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (serie, periodo)
);

CREATE TABLE tipos_cambio (
  fecha       date PRIMARY KEY,
  ars_por_usd numeric NOT NULL CHECK (ars_por_usd > 0),
  cargado_por text NOT NULL,
  cargado_el  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE presupuestos (
  id          serial PRIMARY KEY,
  proyecto_id integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  titulo      text NOT NULL,
  creado_el   timestamptz NOT NULL
);
CREATE INDEX presupuestos_proyecto ON presupuestos (proyecto_id);

-- Cada versión es un documento: sus rubros e ítems van en jsonb (se leen y guardan siempre juntos, y se validan
-- con Zod al leerlos). Una versión enviada no cambia más; `revision` es el bloqueo optimista del borrador.
CREATE TABLE presupuesto_versiones (
  presupuesto_id       integer NOT NULL REFERENCES presupuestos (id) ON DELETE CASCADE,
  numero               integer NOT NULL CHECK (numero > 0),
  revision             integer NOT NULL CHECK (revision > 0),
  estado               text NOT NULL CHECK (estado IN ('borrador', 'enviado', 'aprobado', 'rechazado')),
  moneda               text NOT NULL CHECK (moneda IN ('USD', 'ARS')),
  fecha                date NOT NULL,
  tc_fecha             date,
  tc_ars_por_usd       numeric CHECK (tc_ars_por_usd > 0),
  gastos_generales_pct numeric NOT NULL CHECK (gastos_generales_pct BETWEEN 0 AND 100),
  iva_pct              numeric NOT NULL CHECK (iva_pct BETWEEN 0 AND 100),
  notas                text,
  rubros               jsonb NOT NULL,
  origen               jsonb,
  creada_por           text NOT NULL,
  creada_el            timestamptz NOT NULL,
  enviada_el           date,
  respondida_el        date,
  estado_nota          text,
  estado_por           text,
  PRIMARY KEY (presupuesto_id, numero),
  CHECK ((tc_fecha IS NULL) = (tc_ars_por_usd IS NULL)),
  CHECK (estado = 'borrador' OR enviada_el IS NOT NULL),
  CHECK ((estado IN ('aprobado', 'rechazado')) = (respondida_el IS NOT NULL))
);
