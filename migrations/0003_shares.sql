-- Copies of mixtures that short links open. They don't change when the mixture does.
CREATE TABLE IF NOT EXISTS shares (
  id TEXT NOT NULL PRIMARY KEY,
  userid TEXT NOT NULL, -- who made the link
  data JSON NOT NULL,
  created TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS shares_userid ON shares (userid);
