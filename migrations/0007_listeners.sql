CREATE TABLE IF NOT EXISTS listeners (
  id TEXT PRIMARY KEY,
  last_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_listeners_last ON listeners(last_ms);
