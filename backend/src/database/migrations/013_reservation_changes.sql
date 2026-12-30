USE gastrogest;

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
