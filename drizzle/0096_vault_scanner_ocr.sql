-- Migration 0096: Parent Portal Camera Scanner Chunked Storage, Idempotent Sessions & Searchable PDF OCR
-- Additive idempotent DDL preserving drizzle/schema.ts SHA-256 lock and zero-downtime compatibility.

CREATE TABLE IF NOT EXISTS vault_file_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_key TEXT NOT NULL,
  scan_session_id TEXT NOT NULL,
  student_contact_id INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  total_chunks INTEGER NOT NULL,
  total_bytes INTEGER NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  data_b64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_vault_file_chunks_key_idx
  ON vault_file_chunks (file_key, chunk_index);

CREATE INDEX IF NOT EXISTS idx_vault_file_chunks_session
  ON vault_file_chunks (scan_session_id, chunk_index);

CREATE TABLE IF NOT EXISTS vault_scan_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scan_session_id TEXT NOT NULL UNIQUE,
  student_contact_id INTEGER NOT NULL,
  client_id INTEGER NOT NULL,
  uploaded_by INTEGER NOT NULL,
  file_id INTEGER,
  file_key TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'ieps-504s',
  document_type TEXT NOT NULL DEFAULT 'Scanned Document',
  file_size INTEGER NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 1,
  upload_mode TEXT NOT NULL DEFAULT 'chunked',
  status TEXT NOT NULL DEFAULT 'saved',
  ocr_status TEXT NOT NULL DEFAULT 'queued',
  ocr_provider TEXT NOT NULL DEFAULT 'none',
  ocr_pages_completed INTEGER NOT NULL DEFAULT 0,
  ocr_pages_total INTEGER NOT NULL DEFAULT 0,
  ocr_error_message TEXT,
  ocr_attempts INTEGER NOT NULL DEFAULT 0,
  page_ocr_json TEXT NOT NULL DEFAULT '[]',
  searchable_pdf_ready INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vault_scan_sessions_student
  ON vault_scan_sessions (student_contact_id, created_at);

CREATE INDEX IF NOT EXISTS idx_vault_scan_sessions_file
  ON vault_scan_sessions (file_id);

CREATE INDEX IF NOT EXISTS idx_vault_scan_sessions_ocr_status
  ON vault_scan_sessions (ocr_status, updated_at);
