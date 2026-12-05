import { windowFor, moderateSpot, defaultStartDate, todayKey, PACKAGES, parsePlaceFields, sponsorReadLine, sponsorCreditLine, NATIONWIDE } from "./sponsors.js";

const CT_OFFSET_TESTS = [
  { label: "3pm Nov 21 before show", ms: Date.parse("2026-11-21T21:00:00Z"), pkg: "one", start: null, expect: { start: "2026-11-21", live_end: "2026-11-21", end: "2026-11-22" } },
  { label: "4:30pm Nov 21 during show", ms: Date.parse("2026-11-21T22:30:00Z"), pkg: "one", start: null, expect: { start: "2026-11-21", live_end: "2026-11-21", end: "2026-11-22" } },
  { label: "12:30am Nov 22 after midnight", ms: Date.parse("2026-11-22T06:30:00Z"), pkg: "one", start: null, expect: { start: "2026-11-22", live_end: "2026-11-22", end: "2026-11-23" } },
  { label: "three shows from Nov 21 3pm", ms: Date.parse("2026-11-21T21:00:00Z"), pkg: "three", start: null, expect: { start: "2026-11-21", live_end: "2026-11-23", end: "2026-11-24" } },
  { label: "week from Nov 21 3pm", ms: Date.parse("2026-11-21T21:00:00Z"), pkg: "week", start: null, expect: { start: "2026-11-21", live_end: "2026-11-27", end: "2026-11-28" } },
  { label: "future start honored", ms: Date.parse("2026-11-21T21:00:00Z"), pkg: "one", start: "2026-11-25", expect: { start: "2026-11-25", live_end: "2026-11-25", end: "2026-11-26" } },
  { label: "past start bumped to today", ms: Date.parse("2026-11-21T21:00:00Z"), pkg: "one", start: "2026-11-20", expect: { start: "2026-11-21", live_end: "2026-11-21", end: "2026-11-22" } },
];

const cfg = { show_time: "16:00", end_time: "0:00" };
let failed = 0;
for (const t of CT_OFFSET_TESTS) {
  const w = windowFor(PACKAGES[t.pkg], t.start, cfg, t.ms);
  const ok = w.start === t.expect.start && w.live_end === t.expect.live_end && w.end === t.expect.end;
  if (!ok) {
    failed++;
    console.error("FAIL", t.label, w, "expected", t.expect, "today", todayKey(t.ms), "default", defaultStartDate(cfg, t.ms));
  } else console.log("ok", t.label);
}

function expectMod(label, input, pred) {
  const r = moderateSpot(input);
  if (!pred(r)) { failed++; console.error("FAIL mod", label, r); }
  else console.log("ok mod", label);
}
expectMod("clean", { name: "River Oak Music", message: "Brought to you by River Oak Music — new songs every Friday." }, (r) => r.ok);
expectMod("I am", { name: "I Am Music", message: "This part of the show is brought to you by I Am Music." }, (r) => r.ok);
expectMod("profanity", { name: "Joe", message: "you should fucking hear this" }, (r) => r.hold && r.reasons.includes("profanity"));
expectMod("fm", { name: "Acme", message: "Listen tonight on 98.5 FM." }, (r) => r.hold && r.reasons.includes("FM or AM claim"));
expectMod("phone", { name: "Acme", message: "Call 817-933-7566 for a quote." }, (r) => r.hold && r.reasons.includes("phone number"));
expectMod("link", { name: "Acme", message: "Visit https://spam.example now." }, (r) => r.hold && r.reasons.includes("link"));
expectMod("missing", { name: "", message: "hello" }, (r) => r.reject);


function expectPlace(label, input, pred) {
  const r = parsePlaceFields(input);
  if (!pred(r)) { failed++; console.error("FAIL place", label, r); }
  else console.log("ok place", label);
}
expectPlace("location required", { business_location: "" }, (r) => !r.ok);
expectPlace("online no location ok", { is_online: "on" }, (r) => r.ok && r.is_online === 1 && !r.business_location);
expectPlace("city state", { business_location: "Sherman, Texas", service_area: "North Texas" }, (r) => r.ok && r.business_location === "Sherman, Texas" && r.service_area === "North Texas");
expectPlace("nationwide box", { business_location: "Dallas, TX", nationwide: "1" }, (r) => r.ok && r.service_area === NATIONWIDE);
expectPlace("nationwide text", { is_online: 1, service_area: "anywhere" }, (r) => r.ok && r.service_area === NATIONWIDE);

const line = sponsorReadLine({ name: "Acme Construction", message: "Brought to you by Acme Construction.", service_area: "North Texas" });
if (!/Serving North Texas/.test(line) || !/Acme Construction/.test(line)) { failed++; console.error("FAIL read line", line); }
else console.log("ok read line", line);
const line2 = sponsorReadLine({ name: "Acme Shop", message: "Brought to you by Acme Shop.", is_online: 1, service_area: NATIONWIDE });
if (!/online business/i.test(line2) || !/serving nationwide/i.test(line2)) { failed++; console.error("FAIL online read", line2); }
else console.log("ok online read", line2);
const cred = sponsorCreditLine({ is_online: 1, service_area: NATIONWIDE });
if (cred !== "online, nationwide") { failed++; console.error("FAIL credit", cred); }
else console.log("ok credit", cred);

if (failed) {
  console.error(failed, "failed");
  process.exit(1);
}
console.log("js sponsor helpers ok");
