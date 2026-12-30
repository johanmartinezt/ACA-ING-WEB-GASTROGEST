USE gastrogest;

ALTER TABLE users
  ADD COLUMN area ENUM('General', 'Servicio de mesa', 'Cocina', 'Decoración') NULL AFTER role;

ALTER TABLE reservations
  ADD COLUMN owner_user_id BIGINT UNSIGNED NULL AFTER customer_user_id,
  ADD CONSTRAINT fk_reservations_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE RESTRICT;

ALTER TABLE tasks
  ADD COLUMN assigned_user_id BIGINT UNSIGNED NULL AFTER responsible,
  ADD COLUMN task_kind VARCHAR(40) NULL AFTER assigned_user_id,
  ADD COLUMN assigned_at TIMESTAMP NULL AFTER task_kind,
  ADD CONSTRAINT fk_tasks_assignee FOREIGN KEY (assigned_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  ADD UNIQUE KEY uq_tasks_reservation_kind (reservation_id, task_kind);

UPDATE reservations
SET owner_user_id=(
  SELECT id FROM users
  WHERE role IN ('administrador', 'superadmin') AND active=1
  ORDER BY (role='administrador') DESC, id
  LIMIT 1
)
WHERE owner_user_id IS NULL;

ALTER TABLE reservations MODIFY COLUMN owner_user_id BIGINT UNSIGNED NOT NULL;
