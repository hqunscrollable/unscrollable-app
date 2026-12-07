-- 1.9.29: a second Google address a founder can sign in with. Sign-in only: password reset still goes to users.email.
-- Each address keeps its own pinned Google id.
ALTER TABLE users ADD COLUMN email2 TEXT;
ALTER TABLE users ADD COLUMN google_sub2 TEXT;
