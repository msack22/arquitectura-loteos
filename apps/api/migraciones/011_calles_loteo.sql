-- Calles para ubicarse en el plano 2D del loteo (del plano del agrimensor u OpenStreetMap) y su crédito.
ALTER TABLE loteos ADD COLUMN calles jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE loteos ADD COLUMN credito_calles text NOT NULL DEFAULT '';
