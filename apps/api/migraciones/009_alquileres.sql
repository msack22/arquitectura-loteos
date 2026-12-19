-- Sprint 9: contratos de alquiler y sus cobros. IPC (INDEC) e ICL (BCRA) se cargan como las otras series.

ALTER TABLE indices DROP CONSTRAINT indices_serie_check;
ALTER TABLE indices ADD CONSTRAINT indices_serie_check CHECK (serie IN ('ICC', 'CAC', 'IPC', 'ICL'));

-- Los datos del contrato (partes, fechas, monto, régimen y ajuste) van en jsonb: se leen y guardan siempre juntos y
-- se validan con Zod al leerlos. Tienen datos personales de las partes: solo los ven administración y ventas.
CREATE TABLE contratos_alquiler (
  id           serial PRIMARY KEY,
  revision     integer NOT NULL CHECK (revision > 0),
  propiedad_id integer REFERENCES propiedades (id) ON DELETE SET NULL,
  datos        jsonb NOT NULL,
  rescision    jsonb,
  creado_por   text NOT NULL,
  creado_el    timestamptz NOT NULL
);
CREATE INDEX contratos_alquiler_propiedad ON contratos_alquiler (propiedad_id);

-- Un cobro por mes de contrato. Un contrato con cobros no se borra (se rescinde).
CREATE TABLE cobros_alquiler (
  id             serial PRIMARY KEY,
  contrato_id    integer NOT NULL REFERENCES contratos_alquiler (id) ON DELETE RESTRICT,
  periodo        char(7) NOT NULL CHECK (periodo ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  fecha          date NOT NULL,
  monto          numeric NOT NULL CHECK (monto > 0),
  medio          text NOT NULL CHECK (medio IN ('transferencia', 'efectivo', 'cheque', 'otro')),
  nota           text,
  registrado_por text NOT NULL,
  registrado_el  timestamptz NOT NULL,
  UNIQUE (contrato_id, periodo)
);
