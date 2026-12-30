USE gastrogest;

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
