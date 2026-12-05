import { validate, clean, issues, FRIEND_NAME, DEFAULT_SPOT } from "./sponsorclean.js";
import { windowFor, PACKAGES } from "./sponsors.js";

let failed = 0;
function check(cond, msg) {
  if (!cond) { failed++; console.error("FAIL", msg); }
  else console.log("ok", typeof msg === "string" ? msg : "");
}

check(validate("River Oak Music", "Brought to you by River Oak Music — new songs every Friday.").ok, "clean message");
check(validate("I Am Music", "This part of the show is brought to you by I Am Music.").ok, "I am not AM radio");
check(validate("Classic Country Co", "A classic new song every Friday.").ok, "classic not ass");
check(validate("Sussex Sound", "Greetings from Sussex Sound.").ok, "Sussex not sex");

const rejects = [
  ["Joe", "Call 817-933-7566 for a quote.", "phone"],
  ["Acme", "Visit https://spam.example now.", "link"],
  ["Acme", "Email us at sales@example.com please.", "link"],
  ["Acme", "Search River Oak Music dot com tonight.", "link"],
  ["Acme", "Listen tonight on 98.5 FM.", "radio"],
  ["Acme", "Broadcasting over the air worldwide.", "radio"],
  ["Joe", "you should fucking hear this.", "language"],
  ["Joe", "you should f*cking hear this.", "language"],
  ["Joe", "this is some sh1t.", "language"],
  ["Joe", "what the f u c k", "language"],
  ["Joe", "F.U.C.K. yeah", "language"],
  ["Joe", "a sexy new single", "language"],
];
for (const [n, m, r] of rejects) {
  const v = validate(n, m);
  check(!v.ok && v.reasons.includes(r), ["reject", n, m, r, v]);
}

const r = clean("River Oak Music", "Call 817-933-7566 or visit https://spam.example on 98.5 FM");
check(r.name === "River Oak Music" && r.cleaned && r.usedDefault, r);
check(r.message.includes("This show is brought to you by River Oak Music.") && r.message.includes("Thanks for supporting independent artists."), r.message);
check(!/817|http|FM/i.test(r.message), r.message);

const r2 = clean("nigger", "This show is brought to you by us, new songs every Friday.");
check(r2.name === FRIEND_NAME && r2.usedFriend && !/nigger/i.test(r2.message), r2);

const r3 = clean("f*ck", "hi");
check(r3.name === FRIEND_NAME && r3.message === DEFAULT_SPOT(FRIEND_NAME), r3);

const w = windowFor(PACKAGES.one, null, { show_time: "16:00", end_time: "0:00" }, Date.parse("2026-11-21T21:00:00Z"));
check(w.start === "2026-11-21" && w.end === "2026-11-22", w);

if (failed) { console.error(failed, "failed"); process.exit(1); }
console.log("js clean tests ok");
