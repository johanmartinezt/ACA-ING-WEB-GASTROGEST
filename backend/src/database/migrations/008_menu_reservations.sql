USE gastrogest;

ALTER TABLE menu_items
  ADD COLUMN ingredients VARCHAR(500) NOT NULL DEFAULT '' AFTER description,
  ADD COLUMN flavor_profile VARCHAR(200) NOT NULL DEFAULT '' AFTER ingredients,
  ADD COLUMN featured BOOLEAN NOT NULL DEFAULT FALSE AFTER available,
  ADD COLUMN daily_limit SMALLINT UNSIGNED NULL AFTER featured,
  ADD CONSTRAINT ck_menu_items_daily_limit CHECK (daily_limit IS NULL OR daily_limit > 0);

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
