-- 1.9.21 Funnel stages: each post can carry one stage, for the founders only (the client never sees it).
-- NULL means no stage yet. Old posts stay NULL until someone tags them.
ALTER TABLE posts ADD COLUMN stage TEXT CHECK (stage IS NULL OR stage IN ('attract', 'nurture', 'close'));
