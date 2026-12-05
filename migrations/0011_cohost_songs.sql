CREATE TABLE IF NOT EXISTS cohost_songs (
  id TEXT PRIMARY KEY,
  cohost TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  audio_key TEXT,
  audio_bytes INTEGER DEFAULT 0,
  duration_s REAL,
  audio_ready INTEGER DEFAULT 1,
  link_url TEXT,
  lineup_sub_id TEXT,
  created_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cohost_songs_cohost ON cohost_songs(cohost, created_ms);
