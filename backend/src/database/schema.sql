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
  document_type VARCHAR(20) NULL,
  document_number VARCHAR(30) NULL,
  birth_date DATE NULL,
  address VARCHAR(255) NOT NULL DEFAULT '',
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('cliente', 'empleado', 'administrador', 'superadmin') NOT NULL DEFAULT 'cliente',
  area ENUM('General', 'Servicio de mesa', 'Cocina', 'Decoración') NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_document (document_type, document_number),
  CONSTRAINT ck_users_name CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_user_id BIGINT UNSIGNED NULL,
  owner_user_id BIGINT UNSIGNED NOT NULL,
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
  CONSTRAINT fk_reservations_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE RESTRICT,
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
  assigned_user_id BIGINT UNSIGNED NULL,
  task_kind VARCHAR(40) NULL,
  assigned_at TIMESTAMP NULL,
  completion_requested_at TIMESTAMP NULL,
  completion_requested_by BIGINT UNSIGNED NULL,
  completion_reviewed_at TIMESTAMP NULL,
  completion_reviewed_by BIGINT UNSIGNED NULL,
  status ENUM('Pendiente', 'En proceso', 'Completada') NOT NULL DEFAULT 'Pendiente',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_tasks_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tasks_completion_requester FOREIGN KEY (completion_requested_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_tasks_completion_reviewer FOREIGN KEY (completion_reviewed_by) REFERENCES users(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_tasks_reservation_kind (reservation_id, task_kind),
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
  category ENUM('Entradas', 'Platos', 'Bebidas', 'Cócteles') NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  ingredients VARCHAR(500) NOT NULL DEFAULT '',
  flavor_profile VARCHAR(200) NOT NULL DEFAULT '',
  price DECIMAL(10,2) NULL,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  daily_limit SMALLINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_menu_items_name (name),
  CONSTRAINT ck_menu_items_price CHECK (price IS NULL OR price >= 0),
  CONSTRAINT ck_menu_items_daily_limit CHECK (daily_limit IS NULL OR daily_limit > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS menu_daily_limits (
  menu_item_id INT UNSIGNED NOT NULL,
  service_date DATE NOT NULL,
  daily_limit SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (menu_item_id, service_date),
  CONSTRAINT fk_menu_daily_item FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  CONSTRAINT ck_menu_daily_limit CHECK (daily_limit > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservation_menu_items (
  reservation_id BIGINT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  name_snapshot VARCHAR(100) NOT NULL,
  unit_price_snapshot DECIMAL(10,2) NULL,
  PRIMARY KEY (reservation_id, menu_item_id),
  CONSTRAINT fk_rmi_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rmi_menu_item FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE RESTRICT,
  CONSTRAINT ck_rmi_quantity CHECK (quantity > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservation_menu_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NOT NULL,
  menu_item_id INT UNSIGNED NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  action ENUM('Agregado', 'Modificado', 'Retirado', 'Liberado') NOT NULL,
  previous_quantity SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  new_quantity SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  previous_date DATE NULL,
  new_date DATE NULL,
  changed_by BIGINT UNSIGNED NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_menu_history_reservation (reservation_id, id),
  CONSTRAINT fk_menu_history_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_menu_history_item FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE RESTRICT,
  CONSTRAINT fk_menu_history_user FOREIGN KEY (changed_by) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservation_decorations (
  reservation_id BIGINT UNSIGNED NOT NULL,
  decoration_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (reservation_id, decoration_id),
  CONSTRAINT fk_rd_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rd_decoration FOREIGN KEY (decoration_id) REFERENCES decorations(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cancellation_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('Pendiente', 'Aprobada') NOT NULL DEFAULT 'Pendiente',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL,
  days_notice INT UNSIGNED NULL,
  decoration_count SMALLINT UNSIGNED NULL,
  penalty_amount DECIMAL(10,2) NULL,
  penalty_reason VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cancellation_reservation (reservation_id),
  CONSTRAINT fk_cancellation_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE RESTRICT,
  CONSTRAINT fk_cancellation_requester FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT fk_cancellation_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT ck_cancellation_penalty CHECK (penalty_amount IS NULL OR penalty_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  reservation_id BIGINT UNSIGNED NULL,
  title VARCHAR(120) NOT NULL,
  message VARCHAR(500) NOT NULL,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_notifications_user (user_id, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservation_change_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  reservation_id BIGINT UNSIGNED NOT NULL,
  requested_by BIGINT UNSIGNED NOT NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  proposed_data JSON NOT NULL,
  status ENUM('Pendiente', 'Aprobada', 'Rechazada') NOT NULL DEFAULT 'Pendiente',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TIMESTAMP NULL,
  pending_reservation_id BIGINT UNSIGNED GENERATED ALWAYS AS
    (CASE WHEN status='Pendiente' THEN reservation_id ELSE NULL END) STORED,
  UNIQUE KEY uq_pending_reservation_change (pending_reservation_id),
  KEY ix_reservation_change_reservation (reservation_id),
  CONSTRAINT fk_reservation_change_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id),
  CONSTRAINT fk_reservation_change_requester FOREIGN KEY (requested_by) REFERENCES users(id),
  CONSTRAINT fk_reservation_change_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id)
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
