USE gastrogest;

ALTER TABLE tasks
  ADD COLUMN completion_requested_at TIMESTAMP NULL AFTER assigned_at,
  ADD COLUMN completion_requested_by BIGINT UNSIGNED NULL AFTER completion_requested_at,
  ADD COLUMN completion_reviewed_at TIMESTAMP NULL AFTER completion_requested_by,
  ADD COLUMN completion_reviewed_by BIGINT UNSIGNED NULL AFTER completion_reviewed_at,
  ADD CONSTRAINT fk_tasks_completion_requester FOREIGN KEY (completion_requested_by) REFERENCES users(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_tasks_completion_reviewer FOREIGN KEY (completion_reviewed_by) REFERENCES users(id) ON DELETE RESTRICT;
