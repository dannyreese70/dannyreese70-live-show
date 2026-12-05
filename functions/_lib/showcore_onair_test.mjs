import { sendOnAirNotes, isReplayItem } from "./showcore.js";

let failed = 0;
function ok(label, cond, extra) {
  if (cond) console.log("ok", label);
  else { failed++; console.error("FAIL", label, extra === undefined ? "" : extra); }
}

const start = 1_000_000_000_000;
const first = { filler: false, sub_id: "song1", artist: "Ann", title: "One", a_off: 18_000, s_off: 28_000, dur_ms: 180_000, r_off: 210_500 };
const replay = { filler: false, sub_id: "song1", artist: "Ann", title: "One", a_off: 3_600_000, s_off: 3_610_000, dur_ms: 180_000, r_off: 3_792_500 };
const other = { filler: false, sub_id: "song2", artist: "Bob", title: "Two", a_off: 250_000, s_off: 260_000, dur_ms: 120_000, r_off: 382_500 };
const filler = { filler: true, sub_id: "F-x~1", artist: "Host", title: "Pad", a_off: 0, s_off: 10_000, dur_ms: 18_000, r_off: 30_500 };
const items = [filler, first, other, replay];

function makeEnv(opts = {}) {
  const subs = {
    song1: { id: "song1", artist: "Ann", title: "One", email: opts.email1 === undefined ? "artist-one@example.invalid" : opts.email1, onair_sent: opts.onair1 || 0, status: "locked", show_id: "test-show" },
    song2: { id: "song2", artist: "Bob", title: "Two", email: "artist-two@example.invalid", onair_sent: opts.onair2 || 0, status: "locked", show_id: "test-show" },
  };
  const show = {
    id: "test-show",
    status: opts.showStatus || "locked",
    start_ms: start,
    dur_ms: opts.dur_ms || 4_000_000,
    lineup: JSON.stringify({ items: opts.items || items }),
  };
  const mail = [];
  const updates = [];
  const env = {
    SHOWDB: {
      prepare(sql) {
        const binds = [];
        const self = {
          bind(...args) { binds.push(...args); return self; },
          async all() {
            if (sql.startsWith("PRAGMA table_info(submissions)")) {
              return { results: opts.noCol ? [{ name: "id" }, { name: "email" }] : [{ name: "id" }, { name: "email" }, { name: "onair_sent" }] };
            }
            if (sql.includes("FROM shows WHERE status='locked'")) {
              const now = binds[0];
              const live = show.status === "locked" && show.start_ms <= now && show.start_ms + show.dur_ms > now;
              return { results: live ? [{ ...show }] : [] };
            }
            return { results: [] };
          },
          async first() {
            if (sql.startsWith("SELECT * FROM submissions WHERE id=?")) return subs[binds[0]] || null;
            return null;
          },
          async run() {
            if (sql.startsWith("ALTER TABLE submissions ADD COLUMN onair_sent")) {
              updates.push("alter");
              return { meta: { changes: 0 } };
            }
            if (sql.startsWith("UPDATE submissions SET onair_sent=1")) {
              const id = binds[0];
              const s = subs[id];
              if (s && !s.onair_sent) {
                s.onair_sent = 1;
                updates.push("claim:" + id);
                return { meta: { changes: 1 } };
              }
              updates.push("skip:" + id);
              return { meta: { changes: 0 } };
            }
            if (sql.startsWith("INSERT INTO mail_log")) {
              mail.push({ to: binds[1], subject: binds[2], status: binds[3] });
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          },
        };
        return self;
      },
    },
    _subs: subs,
    _mail: mail,
    _updates: updates,
  };
  return env;
}

ok("replay detector still works", isReplayItem(items, replay) === true && isReplayItem(items, first) === false);

const midFirst = start + first.s_off + 5_000;
const envCol = makeEnv({ noCol: true });
await sendOnAirNotes(envCol, midFirst);
ok("adds onair_sent when missing, then mails once", envCol._updates.includes("alter") && envCol._mail.length === 1);

const env1 = makeEnv();
await sendOnAirNotes(env1, midFirst);
ok("first play claims once", env1._updates.includes("claim:song1") && env1._subs.song1.onair_sent === 1);
ok("first play writes one mail_log row", env1._mail.length === 1, env1._mail);
ok("first play subject uses the title", env1._mail[0] && String(env1._mail[0].subject).includes("One"));
ok("first play does not mail the other song", !env1._updates.includes("claim:song2"));

await sendOnAirNotes(env1, midFirst);
ok("second tick does not mail again", env1._mail.length === 1, env1._mail);
ok("second tick does not reclaim", env1._updates.filter((u) => u === "claim:song1").length === 1);

const envReplay = makeEnv({ onair1: 0 });
await sendOnAirNotes(envReplay, start + replay.s_off + 5_000);
ok("replay does not claim or mail", envReplay._updates.filter((u) => u.startsWith("claim:")).length === 0 && envReplay._mail.length === 0);

const envFill = makeEnv();
await sendOnAirNotes(envFill, start + filler.s_off + 1_000);
ok("host track does not mail", envFill._mail.length === 0 && !envFill._updates.some((u) => u.startsWith("claim:")));

const envNoEmail = makeEnv({ email1: "" });
await sendOnAirNotes(envNoEmail, midFirst);
ok("missing email does not claim", !envNoEmail._updates.includes("claim:song1") && envNoEmail._mail.length === 0);

const envBefore = makeEnv();
await sendOnAirNotes(envBefore, start + first.s_off - 1);
ok("before the song starts, no mail", envBefore._mail.length === 0);

const envAfter = makeEnv();
await sendOnAirNotes(envAfter, start + first.s_off + first.dur_ms);
ok("after the song ends, no mail", envAfter._mail.length === 0);

const envDone = makeEnv({ showStatus: "done" });
await sendOnAirNotes(envDone, midFirst);
ok("done show does not mail", envDone._mail.length === 0);

if (failed) { console.error(failed + " failed"); process.exit(1); }
console.log("all passed");
