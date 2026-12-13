-- Slow network stage 3: a save that is sent twice (a bad signal, a retry from the phone's waiting list) is done once.
-- The phone puts a random key on each save. The first request claims the key (status 0), then stores its answer.
-- A second request with the same key gets the stored answer back and changes nothing. Rows are removed after 3 days.
CREATE TABLE idem (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  sig TEXT NOT NULL,
  status INTEGER NOT NULL DEFAULT 0,
  body TEXT,
  created TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE INDEX idem_created ON idem(created);
