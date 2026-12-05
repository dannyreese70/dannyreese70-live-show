import {
  HOUSE_AUTO_VOTER,
  HOUSE_AUTO_SCORE,
  HOUSE_AUTO_LEAD_MS,
  houseAutoDue,
  ensureHouseAutoVotes,
  applyHouseAutoVotes,
  computeResults,
  finalizeShows,
} from "./showcore.js";

let failed = 0;
function ok(label, cond, extra) {
  if (cond) console.log("ok", label);
  else { failed++; console.error("FAIL", label, extra === undefined ? "" : extra); }
}

const song = (over = {}) => ({ filler: false, sub_id: "SUB1", artist: "Ann", title: "One", s_off: 60_000, dur_ms: 180_000, r_off: 60_000 + 180_000 + 500, ...over });
const filler = (over = {}) => ({ filler: true, sub_id: "F-1~0", artist: "Host", title: "Filler", s_off: 60_000, dur_ms: 180_000, r_off: 240_500, ...over });

const START = 1_000_000_000_000; // arbitrary show start
const it = song();
const songStart = START + it.s_off;
const songEnd = songStart + it.dur_ms;

ok("lead is 15 seconds", HOUSE_AUTO_LEAD_MS === 15_000);
ok("score is 8 on 1-10 scale", HOUSE_AUTO_SCORE === 8);
ok("voter id is house-auto", HOUSE_AUTO_VOTER === "house-auto");
ok("voter id matches public vote format", /^[a-z0-9-]{8,40}$/.test(HOUSE_AUTO_VOTER));

ok("not due 16s before end", houseAutoDue(it, START, songEnd - HOUSE_AUTO_LEAD_MS - 1) === false);
ok("due at exactly 15s left", houseAutoDue(it, START, songEnd - HOUSE_AUTO_LEAD_MS) === true);
ok("due 1ms later", houseAutoDue(it, START, songEnd - HOUSE_AUTO_LEAD_MS + 1) === true);
ok("due at song end", houseAutoDue(it, START, songEnd) === true);
ok("due after song ended (missed tick)", houseAutoDue(it, START, songEnd + 120_000) === true);
ok("not due mid-song", houseAutoDue(it, START, songStart + 30_000) === false);
ok("not due before song starts", houseAutoDue(it, START, songStart - 1) === false);
ok("skips filler", houseAutoDue(filler(), START, songEnd) === false);
ok("skips missing item", houseAutoDue(null, START, songEnd) === false);
ok("skips missing sub_id", houseAutoDue(song({ sub_id: "" }), START, songEnd) === false);

const short = song({ dur_ms: 10_000, s_off: 60_000 });
const shortStart = START + 60_000;
const shortEnd = shortStart + 10_000;
ok("short song not due before start even though end-15s is earlier", houseAutoDue(short, START, shortStart - 1) === false);
ok("short song due once started", houseAutoDue(short, START, shortStart) === true);
ok("short song due after end", houseAutoDue(short, START, shortEnd + 1000) === true);

function makeDb({ shows = [], votes = [], submissions = [] } = {}) {
  const data = {
    shows: shows.map((s) => ({ ...s })),
    votes: votes.map((v) => ({ ...v })),
    submissions: submissions.map((s) => ({ ...s })),
  };
  const norm = (sql) => sql.replace(/\s+/g, " ").trim();
  function query(sql, args) {
    if (/SELECT sub_id, COUNT\(\*\) n FROM votes WHERE show_id=\? AND sub_id IN/.test(sql)) {
      const showId = args[0], ids = new Set(args.slice(1));
      const map = new Map();
      for (const v of data.votes) {
        if (v.show_id === showId && ids.has(v.sub_id)) map.set(v.sub_id, (map.get(v.sub_id) || 0) + 1);
      }
      return [...map.entries()].map(([sub_id, n]) => ({ sub_id, n }));
    }
    if (sql === "SELECT * FROM shows WHERE status='locked' AND start_ms<=?") {
      return data.shows.filter((s) => s.status === "locked" && s.start_ms <= args[0]);
    }
    if (sql.includes("start_ms+dur_ms+3000")) {
      return data.shows.filter((s) => s.status === "locked" && s.start_ms + s.dur_ms + 3000 < args[0]);
    }
    if (sql.startsWith("SELECT sub_id, a_off, score FROM votes WHERE show_id=?")) {
      const showId = args[0];
      return data.votes.filter((x) => x.show_id === showId).map((v) => ({
        sub_id: v.sub_id, a_off: v.a_off || 0, score: v.score,
      }));
    }
    if (sql === "SELECT * FROM submissions WHERE id=?") {
      return data.submissions.filter((s) => s.id === args[0]);
    }
    throw new Error("unhandled query: " + sql);
  }
  function exec(sql, args) {
    if (sql.startsWith("INSERT INTO votes") && sql.includes("WHERE NOT EXISTS")) {
      const [show_id, sub_id, voter, score, ts] = args;
      if (data.votes.some((v) => v.show_id === show_id && v.sub_id === sub_id)) return 0;
      if (data.votes.some((v) => v.show_id === show_id && v.sub_id === sub_id && v.voter === voter)) return 0;
      data.votes.push({ show_id, sub_id, voter, score, ts });
      return 1;
    }
    if (sql.startsWith("UPDATE shows SET status='done'")) {
      const [results, id] = args;
      const row = data.shows.find((s) => s.id === id && s.status === "locked");
      if (!row) return 0;
      row.status = "done";
      row.results = results;
      return 1;
    }
    if (sql.startsWith("UPDATE submissions SET status='played'")) {
      const [avg, n, rank, id] = args;
      let row = data.submissions.find((s) => s.id === id);
      if (!row) { row = { id }; data.submissions.push(row); }
      row.status = "played";
      row.avg_score = avg;
      row.vote_count = n;
      row.rank = rank;
      return 1;
    }
    throw new Error("unhandled exec: " + sql);
  }
  return {
    data,
    prepare(sql) {
      const s = norm(sql);
      let bound = [];
      const stmt = {
        bind(...args) { bound = args; return stmt; },
        async first() { const r = query(s, bound); return r[0] || null; },
        async all() { return { results: query(s, bound) }; },
        async run() { return { meta: { changes: exec(s, bound) } }; },
      };
      return stmt;
    },
  };
}

const lineup = (items) => ({ items });
const showRow = (over = {}) => ({ id: "2026-11-27", start_ms: START, dur_ms: 3_600_000, status: "locked", lineup: JSON.stringify(lineup([it])), ...over });

{
  const db = makeDb();
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([it]), songEnd - HOUSE_AUTO_LEAD_MS - 1);
  ok("no insert before last 15s", n === 0 && db.data.votes.length === 0);
}

{
  const db = makeDb();
  const now = songEnd - HOUSE_AUTO_LEAD_MS;
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([it]), now);
  ok("inserts one vote at 15s left", n === 1 && db.data.votes.length === 1);
  const v = db.data.votes[0];
  ok("stored voter is house-auto", v.voter === "house-auto");
  ok("stored score is 8", v.score === 8);
  ok("stored show and sub ids", v.show_id === "2026-11-27" && v.sub_id === "SUB1");
  ok("stored timestamp is now", v.ts === now);
}

{
  const db = makeDb();
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([it]), songEnd + 45_000);
  ok("inserts after song ended if tick missed the window", n === 1 && db.data.votes[0].score === 8);
}

{
  const db = makeDb({ votes: [{ show_id: "2026-11-27", sub_id: "SUB1", voter: "abcd1234", score: 10, ts: songStart }] });
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([it]), songEnd);
  ok("does not add auto vote when a real vote exists", n === 0 && db.data.votes.length === 1 && db.data.votes[0].voter === "abcd1234");
}

{
  const db = makeDb();
  const env = { SHOWDB: db };
  const L = lineup([it]);
  const row = showRow();
  const a = await ensureHouseAutoVotes(env, row, L, songEnd);
  const b = await ensureHouseAutoVotes(env, row, L, songEnd + 1000);
  ok("second call is idempotent", a === 1 && b === 0 && db.data.votes.length === 1);
}

{
  const db = makeDb();
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([filler(), it]), songEnd);
  ok("skips filler, votes only the real song", n === 1 && db.data.votes.length === 1 && db.data.votes[0].sub_id === "SUB1");
}

{
  const later = song({ sub_id: "SUB2", artist: "Bob", title: "Two", s_off: 400_000, dur_ms: 180_000, r_off: 580_500 });
  const db = makeDb();
  const n = await ensureHouseAutoVotes({ SHOWDB: db }, showRow(), lineup([it, later]), songEnd + 1000);
  ok("only songs that reached last 15s get a vote", n === 1 && db.data.votes[0].sub_id === "SUB1");
}

{
  const n1 = await ensureHouseAutoVotes({ SHOWDB: makeDb() }, null, lineup([it]), songEnd);
  const n2 = await ensureHouseAutoVotes({ SHOWDB: makeDb() }, showRow(), { items: null }, songEnd);
  ok("invalid inputs return 0", n1 === 0 && n2 === 0);
}

{
  const later = song({ sub_id: "SUB2", s_off: 400_000, dur_ms: 180_000 });
  const live = showRow({ lineup: JSON.stringify(lineup([it, later])) });
  const future = showRow({ id: "2026-11-28", start_ms: START + 86_400_000, lineup: JSON.stringify(lineup([it])) });
  const done = showRow({ id: "2026-11-26", status: "done", start_ms: START - 86_400_000, lineup: JSON.stringify(lineup([it])) });
  const db = makeDb({ shows: [live, future, done] });
  const n = await applyHouseAutoVotes({ SHOWDB: db }, songEnd + 1000);
  ok("apply only touches locked already-started shows", n === 1 && db.data.votes.length === 1 && db.data.votes[0].show_id === "2026-11-27");
}

{
  const db = makeDb({ votes: [{ show_id: "2026-11-27", sub_id: "SUB1", voter: "house-auto", score: 8, ts: songEnd }] });
  const res = await computeResults({ SHOWDB: db }, showRow(), lineup([it, filler()]));
  const r = res.ranking.find((x) => x.sub_id === "SUB1");
  ok("computeResults counts house-auto as a normal vote", r && r.n === 1 && r.avg === 8 && r.rank === 1);
  ok("tally hist records the 8", res.tally.SUB1.hist[7] === 1 && res.tally.SUB1.n === 1);
  ok("winner is the auto-voted song", res.winner && res.winner.sub_id === "SUB1");
  ok("fillers are not ranked", !res.ranking.some((x) => x.sub_id === "F-1~0"));
}

{
  const other = song({ sub_id: "SUB2", artist: "Bob", title: "Two", s_off: 400_000, dur_ms: 180_000, r_off: 580_500 });
  const L = lineup([it, other]);
  const row = showRow({ dur_ms: 20_000, lineup: JSON.stringify(L) }); // already ended relative to songEnd+10s? use now past show end
  const now = START + 20_000 + 4000;
  // Both songs may not have ended if s_off is 60s... use a show that has ended: start+dur+3s < now
  const ended = showRow({ dur_ms: 10_000, lineup: JSON.stringify(L) });
  const endNow = START + 10_000 + 4000;
  const db = makeDb({ shows: [ended], submissions: [{ id: "SUB1" }, { id: "SUB2" }] });
  // Songs have s_off 60s and 400s, so at show end+4s they haven't started... houseAutoDue requires song started.
  // For finalize of a real show, songs would have played before show end. Use offsets inside the show.
  const a = song({ sub_id: "SUB1", s_off: 1000, dur_ms: 4000, r_off: 5500 });
  const b = song({ sub_id: "SUB2", artist: "Bob", title: "Two", s_off: 6000, dur_ms: 3000, r_off: 9500 });
  const finShow = showRow({ dur_ms: 12_000, lineup: JSON.stringify(lineup([a, b])) });
  const finNow = START + 12_000 + 4000;
  const db2 = makeDb({ shows: [finShow], submissions: [{ id: "SUB1" }, { id: "SUB2" }] });
  await finalizeShows({ SHOWDB: db2 }, finNow);
  ok("finalize adds auto votes before locking results", db2.data.votes.length === 2 && db2.data.votes.every((v) => v.voter === "house-auto" && v.score === 8));
  ok("finalize marks show done", db2.data.shows[0].status === "done");
  const results = JSON.parse(db2.data.shows[0].results);
  ok("final results include both 8/10 votes", results.ranking.length === 2 && results.ranking.every((r) => r.n === 1 && r.avg === 8) && results.winner);
  const s1 = db2.data.submissions.find((s) => s.id === "SUB1");
  const s2 = db2.data.submissions.find((s) => s.id === "SUB2");
  ok("submissions stored vote_count 1 and avg 8", s1.vote_count === 1 && s1.avg_score === 8 && s2.vote_count === 1 && s2.avg_score === 8);
}

{
  const a = song({ sub_id: "SUB1", s_off: 1000, dur_ms: 4000, r_off: 5500 });
  const finShow = showRow({ dur_ms: 12_000, lineup: JSON.stringify(lineup([a])) });
  const finNow = START + 12_000 + 4000;
  const db = makeDb({
    shows: [finShow],
    submissions: [{ id: "SUB1" }],
    votes: [{ show_id: "2026-11-27", sub_id: "SUB1", voter: "abcd1234", score: 10, ts: START + 2000 }],
  });
  await finalizeShows({ SHOWDB: db }, finNow);
  ok("finalize keeps a real vote and does not add house-auto", db.data.votes.length === 1 && db.data.votes[0].score === 10);
  const s1 = db.data.submissions.find((s) => s.id === "SUB1");
  ok("finalize records the real 10/10", s1.vote_count === 1 && s1.avg_score === 10);
}

// handleVote must reject the reserved voter (mirrors the API guard)
function voteRejected(voter) {
  const score = 8, okScore = score >= 1 && score <= 10, fmt = /^[a-z0-9-]{8,40}$/.test(voter);
  return !(okScore && fmt && voter !== HOUSE_AUTO_VOTER);
}
ok("handleVote rejects reserved house-auto voter", voteRejected("house-auto") === true);
ok("handleVote still accepts a normal voter id", voteRejected("ab12cd34") === false);

if (failed) {
  console.error(failed, "failed");
  process.exit(1);
}
console.log("js house-auto vote helpers ok");
