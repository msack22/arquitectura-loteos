-- Cómo se presenta el mapa en la ficha del loteo (solo mapa 3D, video y mapa, o solo video). Se elige en el panel y
-- no cambia al importar el plano de nuevo.
ALTER TABLE loteos ADD COLUMN presentacion jsonb NOT NULL DEFAULT '{"modo": "mapa", "video": null}'::jsonb;
