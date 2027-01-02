CREATE TABLE IF NOT EXISTS purchase_recovery (
  ref TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  owner TEXT NOT NULL,
  email TEXT NOT NULL,
  token_hash TEXT UNIQUE,
  code_hash TEXT UNIQUE,
  sent_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS purchase_recovery_owner ON purchase_recovery(scope, owner);
