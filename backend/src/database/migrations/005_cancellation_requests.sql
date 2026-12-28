USE gastrogest;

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
