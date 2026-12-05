import { votableItem, playVoteKey, uniqueFirstSubs, computeResults, VOTE_SLACK_MS, firstPlayOff, isFirstPlayVote, isReplayItem } from "./showcore.js";

let failed = 0;
function ok(label, cond, extra) {
  if (cond) console.log("ok", label);
  else { failed++; console.error("FAIL", label, extra === undefined ? "" : extra); }
}

const start = 1_000_000_000_000;
const first = { filler: false, sub_id: "song1", artist: "Ann", title: "One", a_off: 18_000, s_off: 28_000, dur_ms: 180_000, r_off: 210_500 };
const replay = { filler: false, sub_id: "song1", artist: "Ann", title: "One", a_off: 3_600_000, s_off: 3_610_000, dur_ms: 180_000, r_off: 3_792_500 };
const other = { filler: false, sub_id: "song2", artist: "Bob", title: "Two", a_off: 250_000, s_off: 260_000, dur_ms: 120_000, r_off: 382_500 };
const filler = { filler: true, sub_id: "F-x~1", artist: "Host", title: "Pad", a_off: 0, s_off: 10_000, dur_ms: 60_000, r_off: 72_500 };
const items = [filler, first, other, replay];

ok("slack is 1.5s", VOTE_SLACK_MS === 1500);
ok("closed before first play starts", votableItem(items, start, start + first.s_off - 1, "song1") === null);
ok("open at first play start", votableItem(items, start, start + first.s_off, "song1") === first);
ok("open mid first play", votableItem(items, start, start + first.s_off + 30_000, "song1") === first);
ok("open at first play end + slack", votableItem(items, start, start + first.s_off + first.dur_ms + VOTE_SLACK_MS, "song1") === first);
ok("closed after first play window", votableItem(items, start, start + first.s_off + first.dur_ms + VOTE_SLACK_MS + 1, "song1") === null);
ok("open again on the replay", votableItem(items, start, start + replay.s_off + 5_000, "song1") === replay);
ok("replay item is the later slot, not the first", votableItem(items, start, start + replay.s_off + 5_000, "song1").a_off === replay.a_off);
ok("other song is votable in its window", votableItem(items, start, start + other.s_off + 1000, "song2") === other);
ok("host tracks are votable in their window, like before today", votableItem(items, start, start + filler.s_off + 1000, "F-x~1") === filler);
ok("host tracks are not treated as submission replays", isReplayItem(items, filler) === false);
ok("unknown song closed", votableItem(items, start, start + first.s_off + 1000, "nope") === null);
ok("play key includes a_off", playVoteKey("song1", replay.a_off) === "song1@3600000");
ok("first and replay keys differ", playVoteKey("song1", first.a_off) !== playVoteKey("song1", replay.a_off));

// computeResults counts both play-votes toward one Top 5 row
const votes = [
  { show_id: "2026-11-28", sub_id: "song1", voter: "aaa11111", score: 8, a_off: first.a_off },
  { show_id: "2026-11-28", sub_id: "song1", voter: "aaa11111", score: 10, a_off: replay.a_off }, // replay — must not affect Top 5
  { show_id: "2026-11-28", sub_id: "song2", voter: "bbb22222", score: 6, a_off: other.a_off },
  { show_id: "2026-11-28", sub_id: "song1", voter: "legacy01", score: 9, a_off: 0 }, // legacy first-play vote
];
function makeDb() {
  return {
    prepare(sql) {
      const self = {
        bind() { return self; },
        async first() { return null; },
        async all() {
          if (sql.startsWith("SELECT sub_id, a_off, score FROM votes WHERE show_id=?")) {
            return { results: votes.map((v) => ({ sub_id: v.sub_id, a_off: v.a_off, score: v.score })) };
          }
          return { results: [] };
        },
        async run() { return { meta: { changes: 0 } }; },
      };
      return self;
    },
  };
}
const lineup = { items: [first, other, replay] };
ok("replay slot is detected", isReplayItem(lineup.items, replay) === true);
ok("first play is not a replay", isReplayItem(lineup.items, first) === false);
ok("legacy a_off 0 counts as first play", isFirstPlayVote({ sub_id: "song1", a_off: 0 }, firstPlayOff(lineup.items)) === true);
ok("replay a_off is not first play", isFirstPlayVote({ sub_id: "song1", a_off: replay.a_off }, firstPlayOff(lineup.items)) === false);
const res = await computeResults({ SHOWDB: makeDb() }, { id: "2026-11-28", start_ms: start }, lineup);
const s1 = res.ranking.find((r) => r.sub_id === "song1");
ok("Top 5 counts only first-play votes (8 and legacy 9)", s1 && s1.n === 2, s1);
ok("Top 5 average ignores the replay 10", s1 && s1.avg === 8.5, s1);
ok("Top 5 still has one row per song", res.ranking.filter((r) => r.sub_id === "song1").length === 1);
ok("unique list still one entry per submission", uniqueFirstSubs(lineup.items).map((i) => i.sub_id).join() === "song1,song2");
ok("displayed tally is the first-play tally", res.tally.song1.n === 2 && res.tally.song1.avg === 8.5);

if (failed) { console.error(failed + " failed"); process.exit(1); }
console.log("all passed");
