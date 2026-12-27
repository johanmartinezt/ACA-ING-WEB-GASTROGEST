USE gastrogest;

ALTER TABLE spaces
  ADD COLUMN capacity TINYINT UNSIGNED NULL AFTER type,
  ADD COLUMN location_description VARCHAR(160) NOT NULL DEFAULT '' AFTER capacity,
  ADD COLUMN allows_additional_decor BOOLEAN NOT NULL DEFAULT FALSE AFTER location_description,
  ADD CONSTRAINT ck_spaces_capacity
    CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 20);

UPDATE spaces
SET capacity = 2,
    location_description = 'Zona tranquila junto a ventana',
    allows_additional_decor = TRUE
WHERE name = 'Mesa 1' AND type = 'Mesa';

UPDATE spaces
SET capacity = 4,
    location_description = 'Lateral del salón',
    allows_additional_decor = TRUE
WHERE name = 'Mesa 2' AND type = 'Mesa';

UPDATE spaces
SET capacity = 6,
    location_description = 'Centro del salón',
    allows_additional_decor = TRUE
WHERE name = 'Mesa 3' AND type = 'Mesa';

UPDATE spaces
SET capacity = 8,
    location_description = 'Zona lateral amplia',
    allows_additional_decor = TRUE
WHERE name = 'Mesa 4' AND type = 'Mesa';

UPDATE spaces
SET capacity = 12,
    location_description = 'Área grupal próxima al salón de eventos',
    allows_additional_decor = FALSE
WHERE name = 'Mesa 5' AND type = 'Mesa';

UPDATE spaces
SET capacity = 20,
    location_description = 'Área de grupos contigua al salón de eventos',
    allows_additional_decor = FALSE
WHERE name = 'Mesa 6' AND type = 'Mesa';

UPDATE spaces
SET capacity = NULL,
    location_description = 'Salón de eventos',
    allows_additional_decor = TRUE
WHERE name = 'Salón de eventos' AND type = 'Salón de eventos';