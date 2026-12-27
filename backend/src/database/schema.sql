CREATE DATABASE IF NOT EXISTS gastrogest
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gastrogest;

CREATE TABLE IF NOT EXISTS spaces (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL,
  type ENUM('Mesa', 'Salón de eventos') NOT NULL,
  capacity TINYINT UNSIGNED NULL,
  location_description VARCHAR(160) NOT NULL DEFAULT '',
  allows_additional_decor BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_spaces_capacity
  CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 20),
  PRIMARY KEY (id),
  UNIQUE KEY uq_spaces_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(30) NOT NULL DEFAULT '',
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('cliente', 'empleado', 'administrador', 'superadmin') NOT NULL DEFAULT 'cliente',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  CONSTRAINT ck_users_name CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_user_id BIGINT UNSIGNED NULL,
  space_id INT UNSIGNED NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  reservation_date DATE NOT NULL,
  reservation_time TIME NOT NULL,
  guests SMALLINT UNSIGNED NOT NULL,
  status ENUM('Pendiente', 'Confirmada', 'Cancelada', 'Completada', 'No asistió') NOT NULL DEFAULT 'Pendiente',
  notes VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
active_slot TINYINT GENERATED ALWAYS AS
  (CASE WHEN status NOT IN ('Cancelada', 'No asistió') THEN 1 ELSE NULL END) STORED,
  PRIMARY KEY (id),
  CONSTRAINT fk_reservations_customer FOREIGN KEY (customer_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_space FOREIGN KEY (space_id) REFERENCES spaces(id) ON DELETE RESTRICT,
  CONSTRAINT ck_reservations_name CHECK (CHAR_LENGTH(TRIM(customer_name)) > 0),
  CONSTRAINT ck_reservations_phone CHECK (CHAR_LENGTH(TRIM(customer_phone)) > 0),
  CONSTRAINT ck_reservations_guests CHECK (guests > 0),
  UNIQUE KEY uq_reservations_active_slot (space_id, reservation_date, reservation_time, active_slot),
  KEY ix_reservations_date_status (reservation_date, status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  responsible VARCHAR(120) NOT NULL,
  status ENUM('Pendiente', 'En proceso', 'Completada') NOT NULL DEFAULT 'Pendiente',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_tasks_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT ck_tasks_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
  CONSTRAINT ck_tasks_responsible CHECK (CHAR_LENGTH(TRIM(responsible)) > 0),
  KEY ix_tasks_reservation (reservation_id),
  KEY ix_tasks_status_responsible (status, responsible)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS decorations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_decorations_name (name)
) ENGINE=InnoDB;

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

CREATE TABLE IF NOT EXISTS reservation_decorations (
  reservation_id BIGINT UNSIGNED NOT NULL,
  decoration_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (reservation_id, decoration_id),
  CONSTRAINT fk_rd_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rd_decoration FOREIGN KEY (decoration_id) REFERENCES decorations(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT IGNORE INTO spaces
  (name, type, capacity, location_description, allows_additional_decor)
VALUES
  ('Mesa 1', 'Mesa', 2, 'Zona tranquila junto a ventana', TRUE),
  ('Mesa 2', 'Mesa', 4, 'Lateral del salón', TRUE),
  ('Mesa 3', 'Mesa', 6, 'Centro del salón', TRUE),
  ('Mesa 4', 'Mesa', 8, 'Zona lateral amplia', TRUE),
  ('Mesa 5', 'Mesa', 12, 'Área grupal próxima al salón de eventos', FALSE),
  ('Mesa 6', 'Mesa', 20, 'Área de grupos contigua al salón de eventos', FALSE),
  ('Salón de eventos', 'Salón de eventos', NULL, 'Salón de eventos', TRUE);

INSERT IGNORE INTO decorations (name) VALUES
  ('Globos'),
  ('Flores'),
  ('Luces'),
  ('Mantel especial');

INSERT IGNORE INTO menu_items (category, name, description, available) VALUES
  ('Platos', 'Hamburguesa de la casa', 'Pan, carne, vegetales y salsa de la casa.', TRUE),
  ('Platos', 'Patacones con pollo', 'Patacones con pollo y vegetales.', TRUE),
  ('Platos', 'Ensalada fresca', 'Vegetales de temporada.', TRUE),
  ('Bebidas', 'Limonada natural', 'Limonada preparada al momento.', TRUE),
  ('Cócteles', 'Cóctel de frutos rojos', 'Bebida con frutos rojos y cítricos.', TRUE),
  ('Cócteles', 'Cóctel tropical', 'Bebida con frutas tropicales.', FALSE);
