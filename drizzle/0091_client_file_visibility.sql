-- Phase 00.5: Server-side Client File Visibility Sidecar Table
-- Enforces strict parent/staff document isolation across Portal, Document Vault, and /storage/* proxy.
CREATE TABLE IF NOT EXISTS client_file_visibility (
  file_key TEXT PRIMARY KEY,
  file_id INTEGER,
  student_contact_id INTEGER,
  visible_to_client INTEGER NOT NULL DEFAULT 1,
  classification TEXT NOT NULL DEFAULT 'shared',
  updated_by_user_id INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_client_file_visibility_file_id
  ON client_file_visibility (file_id);

CREATE INDEX IF NOT EXISTS idx_client_file_visibility_student
  ON client_file_visibility (student_contact_id, visible_to_client);
