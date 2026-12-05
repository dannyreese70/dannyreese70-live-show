import {
  NEW_SUB_INSERT_AFTER,
  MAX_PLAYS_PER_NIGHT,
  rotateAfter,
  insertNewSongs,
  expandLoop,
  uniqueFirstSubs,
  layoutLineup,
  computeResults,
  playCounts,
  buildNightPlays,
  artistKey,
  spaceArtists,
} from "./showcore.js";
import { SEG } from "./showcfg.js";

let failed = 0;
function ok(label, cond, extra) {
  if (cond) console.log("ok", label);
  else { failed++; console.error("FAIL", label, extra === undefined ? "" : extra); }
}

const song = (id, artist, title = id) => ({
  id, artist, title, tier: "free", kind: "main", audio_ready: 1, duration_s: 60, explicit: 0, photo_bytes: 0, video_ready: 0,
});

const A = song("a", "Ann", "One");
const B = song("b", "Bob", "Two");
const C = song("c", "Cara", "Three");
const D = song("d", "Dan", "Four");
const E = song("e", "Eve", "Five");
const A2 = song("a2", "Ann", "One-B");
const N = song("n", "New", "Fresh");
const NAnn = song("n2", "Ann", "Also Ann");

ok("insert after is 0 (next after the current song)", NEW_SUB_INSERT_AFTER === 0);

ok("rotate after last song starts at the top", rotateAfter([A, B, C, D], "d").map((s) => s.id).join() === "a,b,c,d");
ok("rotate after middle starts at the next song", rotateAfter([A, B, C, D], "b").map((s) => s.id).join() === "c,d,a,b");
ok("rotate with unknown id leaves order", rotateAfter([A, B], "z").map((s) => s.id).join() === "a,b");
ok("rotate empty", rotateAfter([], "a").length === 0);

const ins = insertNewSongs([A, B, C, D, E], [N]);
ok("new song plays next", ins.map((s) => s.id).join() === "n,a,b,c,d,e");

const bump = insertNewSongs([B, C, D], [NAnn], 0, A);
ok("same-artist as current song goes next-but-one, not later", bump.map((s) => s.id).join() === "b,n2,c,d", bump.map((s) => s.id).join());

ok("two new songs play next in arrival order", insertNewSongs([A, B, C, D], [N, E]).map((s) => s.id).join() === "n,e,a,b,c,d");
ok("insert into empty cycle is just the new songs", insertNewSongs([], [N]).map((s) => s.id).join() === "n");

const loop = expandLoop([A, B, C], 7);
ok("expand loops the cycle", loop.map((s) => s.id).join() === "a,b,c,a,b,c,a");
ok("expand empty", expandLoop([], 5).length === 0);

const uniq = uniqueFirstSubs([
  { filler: false, sub_id: "a", r_off: 100 },
  { filler: true, sub_id: "F-1~0", r_off: 200 },
  { filler: false, sub_id: "b", r_off: 300 },
  { filler: false, sub_id: "a", r_off: 400 },
], 0, 350);
ok("uniqueFirstSubs drops fillers and later repeats, respects upTo", uniq.map((i) => i.sub_id).join() === "a,b");

ok("max plays is original plus one replay", MAX_PLAYS_PER_NIGHT === 2);

const counts0 = playCounts([]);
ok("start of night: first play then one replay of each", buildNightPlays([A, B, C], [], counts0).map((s) => s.id).join() === "a,b,c,a,b,c");

const midItems = [
  { filler: false, sub_id: "a", a_off: 100 },
  { filler: false, sub_id: "b", a_off: 200 },
  { filler: false, sub_id: "c", a_off: 300 },
  { filler: false, sub_id: "d", a_off: 350 },
  { filler: false, sub_id: "a", a_off: 400 }, // a already replayed
];
const midCounts = playCounts(midItems);
ok("a already replayed is skipped", (midCounts.get("a") || 0) === 2);
ok("remaining replays stay in order", buildNightPlays([A, B, C, D], [], midCounts).map((s) => s.id).join() === "b,c,d", buildNightPlays([A, B, C, D], [], midCounts).map((s) => s.id).join());
ok("new song plays next during replays, then its one replay comes later", buildNightPlays([B, C, D, E], [N], playCounts([
  { filler: false, sub_id: "b" }, { filler: false, sub_id: "c" }, { filler: false, sub_id: "d" }, { filler: false, sub_id: "e" },
])).map((s) => s.id).join() === "n,b,c,d,e,n");
ok("first play always sits ahead of remaining replays", buildNightPlays([A, B, C, D], [N], playCounts([
  { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" },
])).map((s) => s.id).join() === "n,c,d,a,b,n,c,d");
ok("during leftover first plays, a new song still plays next", buildNightPlays([A, B, C, D, E], [N], playCounts([
  { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" },
])).map((s) => s.id).join() === "n,c,d,e,a,b,n,c,d,e");
ok("insert at 0 is next, ahead of the replay list", insertNewSongs([B, C, D], [N], 0).map((s) => s.id).join() === "n,b,c,d");
ok("after all replays, nothing left", buildNightPlays([A, B], [], playCounts([
  { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" }, { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" },
])).length === 0);
ok("new song after replays are done gets first play plus one replay", buildNightPlays([A, B], [N], playCounts([
  { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" }, { filler: false, sub_id: "a" }, { filler: false, sub_id: "b" },
])).map((s) => s.id).join() === "n,n");

const cycle = [A, B, C, D];
const capMs = 8 * 60 * 60 * 1000; // 8 hours, like a real show
const fillers = [{ id: "F-host", artist: "DANNYREESE70", title: "Host Track", duration_s: 180, photo_bytes: 0 }];
const night = buildNightPlays(cycle, [], new Map());
const lay = layoutLineup([], night, SEG.intro, capMs, "2026-11-28", fillers, 0, 0, "", { stopLoopsAtCap: true, fillToCap: true, maxItems: 400, loopCycle: cycle });
const subPlays = lay.items.filter((i) => !i.filler);
ok("every unique submission is placed", cycle.every((s) => subPlays.some((i) => i.sub_id === s.id)));
ok("each submission gets a first play plus at least one official replay", cycle.every((s) => subPlays.filter((i) => i.sub_id === s.id).length >= 2), playCounts(subPlays));
ok("after the official cycle the lineup loops instead of falling to host tracks", subPlays.length > cycle.length * 2 && !lay.items.some((i) => i.filler), subPlays.length);
ok("loop plays go past two plays per song", cycle.every((s) => subPlays.filter((i) => i.sub_id === s.id).length > 2));
ok("loop restarts from the top of the lineup", (() => {
  const afterOfficial = subPlays.slice(cycle.length * 2);
  return afterOfficial.length >= cycle.length && afterOfficial.slice(0, cycle.length).map((i) => i.sub_id).join() === cycle.map((s) => s.id).join();
})());

ok("artist key is case and space insensitive", artistKey({ artist: "Ann  Marie" }) === artistKey({ artist: "  ann marie " }));
ok("artist key falls back to email when name is blank", artistKey({ artist: "  ", email: "Same@Host.example" }) === artistKey({ artist: "", email: "same@host.example" }));
ok("blank-name songs from different emails stay distinct", artistKey({ email: "artist@example.com" }) !== artistKey({ email: "artist@example.com" }));

const A3 = song("a3", "Ann", "One-C");
const nightAB = buildNightPlays([A, A2, B], [], new Map());
const avoidable = nightAB.some((s, i, arr) => i > 0 && artistKey(s) === artistKey(arr[i - 1]) && arr.slice(i).some((x) => artistKey(x) !== artistKey(s)));
ok("no avoidable same-artist pair across first plays and replays", !avoidable, nightAB.map((s) => s.artist).join());
ok("two Ann songs are split by Bob on first plays", nightAB.slice(0, 3).map((s) => s.id).join() === "a,b,a2", nightAB.slice(0, 3).map((s) => s.id).join());

const onlyAnn = buildNightPlays([A, A2, A3], [], new Map()).map((s) => s.id);
ok("one artist only is allowed back-to-back so the queue does not deadlock", onlyAnn.join() === "a,a2,a3,a,a2,a3", onlyAnn.join());

const playingAnn = { filler: false, sub_id: "ax", artist: "Ann", title: "Now" };
ok("new same-artist song during replays is not next after the current artist", insertNewSongs([B, C, D], [NAnn], 0, playingAnn).map((s) => s.id).join() === "b,n2,c,d", insertNewSongs([B, C, D], [NAnn], 0, playingAnn).map((s) => s.id).join());

const onlyLay = layoutLineup([], buildNightPlays([A, A2], [], new Map()), SEG.intro, capMs, "2026-11-29", fillers, 0, 0, "", { stopLoopsAtCap: true, fillToCap: true, maxItems: 400, loopCycle: [A, A2] });
ok("no host tracks when submissions can loop", !onlyLay.items.some((i) => i.filler) && onlyLay.items.filter((i) => !i.filler).length > 4);
const emptyLay = layoutLineup([], [], SEG.intro, capMs, "2026-11-29-empty", fillers, 0, 0, "", { fillToCap: true, maxItems: 400 });
ok("host tracks only when there are no submissions tonight", emptyLay.items.length > 0 && emptyLay.items.every((i) => i.filler));


// New song 3rd after a fixed current item
const fixed = [{ filler: false, sub_id: "z", artist: "Last", title: "Done", tier: "free", extra: false, explicit: false, photo: false, video: false, dur_ms: 60000, announce: "x", clip_h: "x", a_off: 0, s_off: 10000, r_off: 72500, spot: false }];
const upcoming = insertNewSongs(rotateAfter([A, B, C, D], "z"), [N]); // z not in cycle, order stays A,B,C,D then insert N next
ok("when last played is not in cycle, insert is still next", upcoming.map((s) => s.id).join() === "n,a,b,c,d");

const db = {
  prepare(sql) {
    const self = {
      bind() { return self; },
      async first() { return null; },
      async all() { return { results: [] }; },
      async run() { return { meta: { changes: 0 } }; },
    };
    if (sql.startsWith("SELECT sub_id, COUNT(*) n, AVG(score) avg")) {
      self.all = async () => ({ results: [{ sub_id: "a", n: 2, avg: 9, c1: 0, c2: 0, c3: 0, c4: 0, c5: 0, c6: 0, c7: 0, c8: 0, c9: 2, c10: 0 }] });
    }
    return self;
  },
};
const loopedLineup = { items: [
  { filler: false, sub_id: "a", artist: "Ann", title: "One", r_off: 100 },
  { filler: false, sub_id: "b", artist: "Bob", title: "Two", r_off: 200 },
  { filler: false, sub_id: "a", artist: "Ann", title: "One", r_off: 300 },
] };
const res = await computeResults({ SHOWDB: db }, { id: "2026-11-28", start_ms: 0 }, loopedLineup);
ok("leaderboard has each song once even when it looped", res.ranking.length === 2, res.ranking);
ok("looped song keeps a single rank", res.ranking.filter((r) => r.sub_id === "a").length === 1);

if (failed) { console.error(failed + " failed"); process.exit(1); }
console.log("all passed");
