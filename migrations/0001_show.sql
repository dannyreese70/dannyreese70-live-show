CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY, created_ms INTEGER NOT NULL, artist TEXT NOT NULL, email TEXT NOT NULL, title TEXT NOT NULL,
  genre TEXT, link_url TEXT, audio_bytes INTEGER DEFAULT 0, duration_s REAL, analysis TEXT,
  tier TEXT NOT NULL DEFAULT 'free', paid_cents INTEGER DEFAULT 0, paid_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'queued', show_id TEXT, token TEXT NOT NULL, rights_ms INTEGER, ip_hash TEXT,
  confirm_sent INTEGER DEFAULT 0, reminded INTEGER DEFAULT 0, results_sent INTEGER DEFAULT 0, avg_score REAL, vote_count INTEGER DEFAULT 0, rank INTEGER
);
CREATE INDEX IF NOT EXISTS idx_sub_status ON submissions(status, tier, paid_ms, created_ms);
CREATE TABLE IF NOT EXISTS shows (
  id TEXT PRIMARY KEY, start_ms INTEGER NOT NULL, lock_ms INTEGER, dur_ms INTEGER NOT NULL, lineup TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'locked', results TEXT, reminders_sent INTEGER DEFAULT 0, results_sent INTEGER DEFAULT 0, created_ms INTEGER
);
CREATE TABLE IF NOT EXISTS votes (
  show_id TEXT NOT NULL, sub_id TEXT NOT NULL, voter TEXT NOT NULL, score INTEGER NOT NULL, ts INTEGER NOT NULL,
  PRIMARY KEY (show_id, sub_id, voter)
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, product TEXT NOT NULL, cents INTEGER NOT NULL, email TEXT NOT NULL, name TEXT,
  sub_id TEXT, answers TEXT, status TEXT NOT NULL DEFAULT 'pending', sq_order_id TEXT, sq_payment_id TEXT, pay_url TEXT,
  created_ms INTEGER NOT NULL, paid_ms INTEGER, last_check_ms INTEGER DEFAULT 0,
  delivery TEXT NOT NULL DEFAULT 'none', delivery_ms INTEGER, delivery_err TEXT, report TEXT
);
CREATE INDEX IF NOT EXISTS idx_ord_sq ON orders(sq_order_id);
CREATE TABLE IF NOT EXISTS mail_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, to_addr TEXT, subject TEXT, status TEXT, body TEXT);
CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, n INTEGER, ts INTEGER);
