USE gastrogest;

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

SET @column_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'reservations'
    AND column_name = 'customer_user_id'
);

SET @statement = IF(
  @column_exists = 0,
  'ALTER TABLE reservations ADD COLUMN customer_user_id BIGINT UNSIGNED NULL AFTER id, ADD CONSTRAINT fk_reservations_customer FOREIGN KEY (customer_user_id) REFERENCES users(id) ON DELETE RESTRICT',
  'SELECT 1'
);

PREPARE migration FROM @statement;
EXECUTE migration;
DEALLOCATE PREPARE migration;
