USE gastrogest;

ALTER TABLE users
  ADD COLUMN document_type VARCHAR(20) NULL AFTER phone,
  ADD COLUMN document_number VARCHAR(30) NULL AFTER document_type,
  ADD COLUMN birth_date DATE NULL AFTER document_number,
  ADD COLUMN address VARCHAR(255) NOT NULL DEFAULT '' AFTER birth_date,
  ADD UNIQUE KEY uq_users_document (document_type, document_number);
