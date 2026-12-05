CREATE TABLE IF NOT EXISTS sponsors (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  paid_ms INTEGER,
  package TEXT NOT NULL,
  shows INTEGER NOT NULL,
  cents INTEGER NOT NULL,
  name TEXT NOT NULL,
  message TEXT,
  email TEXT,
  website TEXT,
  start_date TEXT,
  end_date TEXT,
  live_end TEXT,
  status TEXT NOT NULL,
  hold_reason TEXT,
  approve_token TEXT,
  audio_ready INTEGER DEFAULT 0,
  audio_error TEXT,
  ingest_ms INTEGER
);
CREATE INDEX IF NOT EXISTS idx_sponsors_order ON sponsors(order_id);
CREATE INDEX IF NOT EXISTS idx_sponsors_status ON sponsors(status, audio_ready, start_date, end_date);
