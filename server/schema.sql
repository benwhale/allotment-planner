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
