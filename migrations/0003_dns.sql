CREATE TABLE IF NOT EXISTS dns_jobs (
 id TEXT PRIMARY KEY, host TEXT NOT NULL, weekly INTEGER NOT NULL DEFAULT 0,
 due INTEGER, result TEXT, previous_success TEXT
);
CREATE INDEX IF NOT EXISTS dns_due ON dns_jobs(due);
