CREATE DATABASE IF NOT EXISTS gastrogest
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gastrogest;

CREATE TABLE IF NOT EXISTS spaces (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL,
  type ENUM('Mesa', 'Salón de eventos') NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (id),
  UNIQUE KEY uq_spaces_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  space_id INT UNSIGNED NOT NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  reservation_date DATE NOT NULL,
  reservation_time TIME NOT NULL,
  guests SMALLINT UNSIGNED NOT NULL,
  status ENUM('Pendiente', 'Confirmada', 'Cancelada', 'Completada') NOT NULL DEFAULT 'Pendiente',
  notes VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  active_slot TINYINT GENERATED ALWAYS AS
    (CASE WHEN status <> 'Cancelada' THEN 1 ELSE NULL END) STORED,
  PRIMARY KEY (id),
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

CREATE TABLE IF NOT EXISTS reservation_decorations (
  reservation_id BIGINT UNSIGNED NOT NULL,
  decoration_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (reservation_id, decoration_id),
  CONSTRAINT fk_rd_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rd_decoration FOREIGN KEY (decoration_id) REFERENCES decorations(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT IGNORE INTO spaces (name, type) VALUES
  ('Mesa 1', 'Mesa'),
  ('Mesa 2', 'Mesa'),
  ('Mesa 3', 'Mesa'),
  ('Mesa 4', 'Mesa'),
  ('Mesa 5', 'Mesa'),
  ('Mesa 6', 'Mesa'),
  ('Salón de eventos', 'Salón de eventos');

INSERT IGNORE INTO decorations (name) VALUES
  ('Globos'),
  ('Flores'),
  ('Luces'),
  ('Mantel especial');
