-- 1.9.32: the LinkedIn headline under a name in the post preview, and a photo for each client.
-- Photos live in the avatars table (kind 'user' already exists, kind 'client' is new); avatar_v changes when a photo changes.
ALTER TABLE users ADD COLUMN li_headline TEXT;
ALTER TABLE clients ADD COLUMN li_headline TEXT;
ALTER TABLE clients ADD COLUMN avatar_v TEXT;
