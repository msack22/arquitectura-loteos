-- Sprint 8: portal del cliente. Un enlace privado por proyecto; se guarda solo el hash SHA-256 del token, así que
-- ni una copia de la base alcanza para entrar. Regenerar reemplaza la fila (el enlace anterior deja de andar).

CREATE TABLE accesos_portal (
  proyecto_id integer PRIMARY KEY REFERENCES proyectos (id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  creado_el   timestamptz NOT NULL,
  creado_por  text NOT NULL
);
