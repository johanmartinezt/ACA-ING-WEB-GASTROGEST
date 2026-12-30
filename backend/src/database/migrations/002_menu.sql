USE gastrogest;

CREATE TABLE IF NOT EXISTS menu_items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category ENUM('Platos', 'Bebidas', 'Cócteles') NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  price DECIMAL(10,2) NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_menu_items_name (name),
  CONSTRAINT ck_menu_items_price CHECK (price IS NULL OR price >= 0)
) ENGINE=InnoDB;

INSERT IGNORE INTO menu_items (category, name, description, available) VALUES
  ('Platos', 'Hamburguesa de la casa', 'Pan, carne, vegetales y salsa de la casa.', TRUE),
  ('Platos', 'Patacones con pollo', 'Patacones con pollo y vegetales.', TRUE),
  ('Platos', 'Ensalada fresca', 'Vegetales de temporada.', TRUE),
  ('Bebidas', 'Limonada natural', 'Limonada preparada al momento.', TRUE),
  ('Cócteles', 'Cóctel de frutos rojos', 'Bebida con frutos rojos y cítricos.', TRUE),
  ('Cócteles', 'Cóctel tropical', 'Bebida con frutas tropicales.', FALSE);
