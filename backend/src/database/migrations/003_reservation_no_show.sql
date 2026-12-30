USE gastrogest;

ALTER TABLE reservations
  DROP INDEX uq_reservations_active_slot,
  MODIFY COLUMN status
    ENUM('Pendiente', 'Confirmada', 'Cancelada', 'Completada', 'No asistió')
    NOT NULL DEFAULT 'Pendiente',
  MODIFY COLUMN active_slot TINYINT
    GENERATED ALWAYS AS
      (CASE WHEN status NOT IN ('Cancelada', 'No asistió') THEN 1 ELSE NULL END)
    STORED,
  ADD UNIQUE KEY uq_reservations_active_slot
    (space_id, reservation_date, reservation_time, active_slot);