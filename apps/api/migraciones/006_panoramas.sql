-- Fotos 360° de cada loteo (pines del mapa 3D). Es una lista corta que se reemplaza entera al importar el plano.
ALTER TABLE loteos ADD COLUMN panoramas jsonb NOT NULL DEFAULT '[]'::jsonb;
