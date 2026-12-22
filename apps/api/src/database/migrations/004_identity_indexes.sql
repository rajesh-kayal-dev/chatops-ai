-- Fail safely if pre-existing case-variant duplicates need manual review.
-- No user rows or credentials are rewritten or deleted.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_normalized ON users (LOWER(email));
