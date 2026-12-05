ALTER TABLE submissions ADD COLUMN youtube_url TEXT;

CREATE TABLE IF NOT EXISTS yt_subscriptions (
  channel_id TEXT PRIMARY KEY,
  artist TEXT,
  show_id TEXT,
  sub_id TEXT,
  youtube_url TEXT,
  subscribed_ms INTEGER,
  status TEXT NOT NULL,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_yt_subs_show ON yt_subscriptions(show_id, subscribed_ms);
