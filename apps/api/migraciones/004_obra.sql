-- Sprint 6: gastos de obra y certificados de avance, colgados de un presupuesto.

-- Un gasto va a un rubro de la versión aprobada (por su referencia estable) o a ninguno. No se borra: se anula.
CREATE TABLE gastos (
  id             serial PRIMARY KEY,
  presupuesto_id integer NOT NULL REFERENCES presupuestos (id) ON DELETE CASCADE,
  fecha          date NOT NULL,
  rubro_ref      text CHECK (rubro_ref ~ '^[\w-]{1,40}$'),
  rubro_nombre   text,
  proveedor_id   integer REFERENCES contactos (id) ON DELETE SET NULL,
  descripcion    text NOT NULL,
  moneda         text NOT NULL CHECK (moneda IN ('USD', 'ARS')),
  monto          numeric NOT NULL CHECK (monto > 0),
  tc_fecha       date,
  tc_ars_por_usd numeric CHECK (tc_ars_por_usd > 0),
  comprobante    text CHECK (comprobante ~ '^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  cargado_por    text NOT NULL,
  cargado_el     timestamptz NOT NULL,
  anulado_por    text,
  anulado_el     timestamptz,
  anulado_motivo text,
  CHECK ((rubro_ref IS NULL) = (rubro_nombre IS NULL)),
  CHECK ((tc_fecha IS NULL) = (tc_ars_por_usd IS NULL)),
  CHECK ((anulado_el IS NULL) = (anulado_por IS NULL) AND (anulado_el IS NULL) = (anulado_motivo IS NULL))
);
CREATE INDEX gastos_presupuesto ON gastos (presupuesto_id);

-- Un certificado guarda el avance acumulado por rubro (jsonb, validado con Zod al leer) y la versión aprobada
-- con la que se certificó. Los montos se calculan: esa versión ya no cambia.
CREATE TABLE certificados (
  id             serial PRIMARY KEY,
  presupuesto_id integer NOT NULL REFERENCES presupuestos (id) ON DELETE CASCADE,
  numero         integer NOT NULL CHECK (numero > 0),
  version_numero integer NOT NULL,
  revision       integer NOT NULL CHECK (revision > 0),
  estado         text NOT NULL CHECK (estado IN ('borrador', 'emitido', 'cobrado')),
  fecha          date NOT NULL,
  avances        jsonb NOT NULL,
  fotos          jsonb NOT NULL,
  nota           text,
  creado_por     text NOT NULL,
  creado_el      timestamptz NOT NULL,
  emitido_el     date,
  cobrado_el     date,
  estado_por     text,
  UNIQUE (presupuesto_id, numero),
  FOREIGN KEY (presupuesto_id, version_numero) REFERENCES presupuesto_versiones (presupuesto_id, numero),
  CHECK ((estado = 'borrador') = (emitido_el IS NULL)),
  CHECK ((estado = 'cobrado') = (cobrado_el IS NOT NULL))
);
-- A lo sumo un borrador por presupuesto.
CREATE UNIQUE INDEX certificados_un_borrador ON certificados (presupuesto_id) WHERE estado = 'borrador';
