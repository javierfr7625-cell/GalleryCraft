-- Stores the Google Drive folder ID (non-secret identifier) to detect when a
-- photographer pastes a folder URL that already has a published gallery, so
-- Studio can prompt for the edit password instead of creating duplicates.

ALTER TABLE galleries ADD COLUMN drive_folder_id TEXT;

CREATE INDEX IF NOT EXISTS idx_galleries_drive_folder_id
  ON galleries (drive_folder_id)
  WHERE drive_folder_id IS NOT NULL;
