-- Adds optional per-gallery edit password hash (PBKDF2-SHA256) so photographers
-- can edit or delete their published galleries from any device without user accounts.
-- Format: pbkdf2$<iterations>$<salt_b64url>$<derived_b64url>

ALTER TABLE galleries ADD COLUMN edit_password_hash TEXT;
