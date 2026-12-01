-- Migration 0029 (1.9.17): the app may post a post's planned comments by itself only if this post has been switched on for it.
-- Off by default. A client post also needs the client's approval of the current draft. Nothing changes for existing posts.
ALTER TABLE posts ADD COLUMN auto_comments INTEGER NOT NULL DEFAULT 0;
