-- GalleryCraft minimal SQLite schema (Cloudflare D1)
-- Stores only lightweight gallery metadata & photo ID manifests (~5-20 KB/gallery).
-- Actual high-resolution photos stay sovereign in the photographer's Google Drive / R2.

CREATE TABLE IF NOT EXISTS galleries (
  slug          TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  date          TEXT NOT NULL,
  provider      TEXT NOT NULL DEFAULT 'gdrive',
  manifest_json TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_galleries_created_at ON galleries (created_at DESC);
