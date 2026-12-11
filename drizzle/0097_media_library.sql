-- Company-Specific Media Library (PG-010-MED)
-- Additive migration keeping drizzle/schema.ts intact and isolating company media
-- strictly away from Student Document Vault (`clientFiles`, `vault_scan_sessions`).

CREATE TABLE IF NOT EXISTS media_library_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
  parent_folder_id INTEGER DEFAULT NULL,
  name TEXT NOT NULL,
  created_by INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_media_folders_company_parent
  ON media_library_folders(company_id, parent_folder_id);

CREATE TABLE IF NOT EXISTS media_library_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id TEXT NOT NULL UNIQUE,
  company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
  folder_id INTEGER DEFAULT NULL,
  name TEXT NOT NULL,
  original_file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  asset_kind TEXT NOT NULL DEFAULT 'image',
  file_size INTEGER NOT NULL DEFAULT 0,
  width INTEGER DEFAULT NULL,
  height INTEGER DEFAULT NULL,
  storage_key TEXT NOT NULL,
  uploaded_by INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_media_assets_company_folder
  ON media_library_assets(company_id, folder_id);

CREATE INDEX IF NOT EXISTS idx_media_assets_company_name
  ON media_library_assets(company_id, name);

CREATE TABLE IF NOT EXISTS media_library_entity_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL DEFAULT 'waypoint-advocates',
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  asset_public_id TEXT NOT NULL,
  show_in_parent_portal INTEGER NOT NULL DEFAULT 1,
  override_mode TEXT NOT NULL DEFAULT 'inherit',
  portal_visibility_override TEXT NOT NULL DEFAULT 'inherit',
  crop_preset TEXT NOT NULL DEFAULT 'cover_16_9',
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_by INTEGER DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_entity_links_unique
  ON media_library_entity_links(company_id, entity_type, entity_id, role, asset_public_id);

CREATE INDEX IF NOT EXISTS idx_media_entity_links_lookup
  ON media_library_entity_links(company_id, entity_type, entity_id, role);

CREATE INDEX IF NOT EXISTS idx_media_entity_links_asset
  ON media_library_entity_links(company_id, asset_public_id);
