-- Sprint 4: contactos, proyectos con etapas, cobros de honorarios e hitos.
-- Los contactos son datos personales: existen solo en la base (nunca en el repo ni en los logs).
CREATE TABLE contactos (
  id             serial PRIMARY KEY,
  tipo           text NOT NULL CHECK (tipo IN ('cliente', 'contratista', 'proveedor')),
  nombre         text NOT NULL,
  telefono       text,
  email          text,
  cuit           text,
  notas          text,
  creado_el      timestamptz NOT NULL DEFAULT now(),
  actualizado_el timestamptz NOT NULL DEFAULT now()
);

-- `version` es el bloqueo optimista: cada cambio la sube y un cambio basado en una versión vieja no se aplica.
-- El lote se guarda sin clave foránea a `lotes`: un módulo no depende de las tablas de otro (docs/ARQUITECTURA.md).
CREATE TABLE proyectos (
  id             serial PRIMARY KEY,
  version        integer NOT NULL DEFAULT 1,
  nombre         text NOT NULL,
  cliente_id     integer NOT NULL REFERENCES contactos (id),
  ubicacion_tipo text NOT NULL CHECK (ubicacion_tipo IN ('lote', 'direccion')),
  propiedad_id   integer,
  lote_id        text,
  direccion      text,
  localidad      text,
  tipo_obra      text NOT NULL,
  superficie_m2  numeric CHECK (superficie_m2 > 0),
  estado         text NOT NULL CHECK (estado IN ('activo', 'pausado', 'terminado', 'cancelado')),
  honorario_total_monto  numeric CHECK (honorario_total_monto >= 0),
  honorario_total_moneda text CHECK (honorario_total_moneda IN ('USD', 'ARS')),
  notas          text,
  creado_el      timestamptz NOT NULL,
  actualizado_el timestamptz NOT NULL DEFAULT now(),
  CHECK ((honorario_total_monto IS NULL) = (honorario_total_moneda IS NULL)),
  CHECK (ubicacion_tipo <> 'lote' OR (propiedad_id IS NOT NULL AND lote_id IS NOT NULL)),
  CHECK (ubicacion_tipo <> 'direccion' OR (direccion IS NOT NULL AND localidad IS NOT NULL))
);
CREATE INDEX proyectos_cliente ON proyectos (cliente_id);
CREATE INDEX proyectos_lote ON proyectos (propiedad_id, lote_id) WHERE ubicacion_tipo = 'lote';

-- El honorario de la etapa (monto fijo o porcentaje) va en jsonb y se valida con Zod al leerlo.
CREATE TABLE etapas_proyecto (
  proyecto_id     integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  clave           text NOT NULL,
  orden           smallint NOT NULL,
  estado          text NOT NULL CHECK (estado IN ('pendiente', 'en_curso', 'terminada')),
  inicio_el       date,
  fin_previsto_el date,
  fin_el          date,
  honorario       jsonb,
  PRIMARY KEY (proyecto_id, clave),
  CHECK (estado <> 'pendiente' OR (inicio_el IS NULL AND fin_el IS NULL)),
  CHECK (estado <> 'en_curso' OR (inicio_el IS NOT NULL AND fin_el IS NULL)),
  CHECK (estado <> 'terminada' OR (inicio_el IS NOT NULL AND fin_el IS NOT NULL AND fin_el >= inicio_el))
);

-- Un cobro mal cargado se anula (queda registrado quién y cuándo), no se borra.
CREATE TABLE cobros_honorarios (
  id             serial PRIMARY KEY,
  proyecto_id    integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  etapa          text NOT NULL,
  fecha          date NOT NULL,
  monto          numeric NOT NULL CHECK (monto > 0),
  moneda         text NOT NULL CHECK (moneda IN ('USD', 'ARS')),
  medio          text NOT NULL,
  nota           text,
  registrado_por text NOT NULL,
  registrado_el  timestamptz NOT NULL DEFAULT now(),
  anulado_por    text,
  anulado_el     timestamptz,
  FOREIGN KEY (proyecto_id, etapa) REFERENCES etapas_proyecto (proyecto_id, clave)
);
CREATE INDEX cobros_proyecto ON cobros_honorarios (proyecto_id) WHERE anulado_el IS NULL;

CREATE TABLE hitos_proyecto (
  id             serial PRIMARY KEY,
  proyecto_id    integer NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  fecha          date NOT NULL,
  titulo         text NOT NULL,
  detalle        text,
  registrado_por text NOT NULL,
  registrado_el  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX hitos_proyecto_fecha ON hitos_proyecto (proyecto_id, fecha);
