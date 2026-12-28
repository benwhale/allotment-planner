-- One space for each set of paired devices. The service takes one (server/service.ts).
CREATE TABLE IF NOT EXISTS spaces (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL
);

-- The latest version of each record, encrypted, under a name that says nothing about it.
CREATE TABLE IF NOT EXISTS records (
  space TEXT NOT NULL,
  name TEXT NOT NULL,
  seq INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (space, name)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS records_by_seq ON records (space, seq, name);

-- Which photos are in the bucket, and how large they are.
CREATE TABLE IF NOT EXISTS photos (
  space TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  PRIMARY KEY (space, name)
) WITHOUT ROWID;

-- Kept up to date, because reading every photo to add them up would use up what is free in a day.
CREATE TABLE IF NOT EXISTS photo_totals (
  space TEXT PRIMARY KEY,
  bytes INTEGER NOT NULL
) WITHOUT ROWID;
