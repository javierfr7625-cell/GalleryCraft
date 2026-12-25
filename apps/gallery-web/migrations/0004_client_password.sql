-- Adds optional per-gallery client access password hash (PBKDF2-SHA256) so
-- photographers can lock a gallery so only guests with this password can view it.
-- Separate from `edit_password_hash` (which is photographer-only for editing/deleting).

ALTER TABLE galleries ADD COLUMN client_password_hash TEXT;
