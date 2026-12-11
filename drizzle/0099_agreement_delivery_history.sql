-- Additive migration 0099: Agreements Signing Desk core tables & delivery audit history
-- Preserves drizzle/schema.ts SHA-256 lock while ensuring agreement_templates, agreements,
-- agreement_signers, and agreement_delivery_events exist across D1 and local SQLite.

CREATE TABLE IF NOT EXISTS agreement_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT NULL,
  agreement_type TEXT NOT NULL DEFAULT 'service_agreement',
  content TEXT NOT NULL,
  merge_fields TEXT DEFAULT NULL,
  required_acknowledgments TEXT DEFAULT NULL,
  initials_required INTEGER NOT NULL DEFAULT 0,
  signature_config TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS agreement_templates_owner_idx
  ON agreement_templates(owner_id);

CREATE TABLE IF NOT EXISTS agreements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_id INTEGER DEFAULT NULL,
  owner_id INTEGER NOT NULL,
  client_id INTEGER NOT NULL,
  student_contact_id INTEGER DEFAULT NULL,
  service_id INTEGER DEFAULT NULL,
  plan_id INTEGER DEFAULT NULL,
  advocate_id INTEGER DEFAULT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  sent_at TEXT DEFAULT NULL,
  viewed_at TEXT DEFAULT NULL,
  signed_at TEXT DEFAULT NULL,
  completed_at TEXT DEFAULT NULL,
  expires_at TEXT DEFAULT NULL,
  signer_name TEXT DEFAULT NULL,
  signer_ip TEXT DEFAULT NULL,
  user_agent TEXT DEFAULT NULL,
  signature_url TEXT DEFAULT NULL,
  signature_key TEXT DEFAULT NULL,
  initials_data TEXT DEFAULT NULL,
  acknowledgment_data TEXT DEFAULT NULL,
  merge_field_snapshot TEXT DEFAULT NULL,
  signed_pdf_url TEXT DEFAULT NULL,
  signed_pdf_key TEXT DEFAULT NULL,
  document_hash TEXT DEFAULT NULL,
  content_locked INTEGER NOT NULL DEFAULT 0,
  internal_notes TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS agreements_owner_idx
  ON agreements(owner_id);

CREATE INDEX IF NOT EXISTS agreements_client_idx
  ON agreements(client_id);

CREATE INDEX IF NOT EXISTS agreements_student_idx
  ON agreements(student_contact_id);

CREATE TABLE IF NOT EXISTS agreement_signers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agreement_id INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'client',
  name TEXT NOT NULL,
  email TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  signed_at TEXT DEFAULT NULL,
  signature_url TEXT DEFAULT NULL,
  signature_key TEXT DEFAULT NULL,
  ip_address TEXT DEFAULT NULL,
  user_agent TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS agreement_signers_agreement_idx
  ON agreement_signers(agreement_id);

CREATE TABLE IF NOT EXISTS agreement_delivery_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agreement_id INTEGER NOT NULL,
  owner_id INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  recipient_email TEXT DEFAULT NULL,
  summary TEXT NOT NULL,
  actor_name TEXT DEFAULT NULL,
  metadata_json TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_agreement_delivery_events_agreement
  ON agreement_delivery_events(agreement_id, created_at);

CREATE INDEX IF NOT EXISTS idx_agreement_delivery_events_owner
  ON agreement_delivery_events(owner_id, agreement_id);
