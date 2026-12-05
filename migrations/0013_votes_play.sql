-- One vote per listener per play (a_off), so replays can be voted on again.
-- Applied at runtime by ensureVotesSchema if the live DB is still on the old key.
CREATE TABLE IF NOT EXISTS votes_v2 (
  show_id TEXT NOT NULL, sub_id TEXT NOT NULL, voter TEXT NOT NULL, score INTEGER NOT NULL, ts INTEGER NOT NULL,
  a_off INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (show_id, sub_id, voter, a_off)
);
INSERT OR IGNORE INTO votes_v2 (show_id, sub_id, voter, score, ts, a_off)
  SELECT show_id, sub_id, voter, score, ts, 0 FROM votes;
DROP TABLE IF EXISTS votes;
ALTER TABLE votes_v2 RENAME TO votes;
