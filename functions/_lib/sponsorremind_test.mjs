import { reminderDue, isUnpaidSponsor, showDatePassed, showDatesLabel, pkgName, payLink, sponsorPayReminderCopy, TWO_DAYS_MS, THIRTY_DAYS_MS } from "./sponsorremind.js";

const now = Date.parse("2026-11-25T20:33:00Z"); // afternoon CT on Nov 25
let failed = 0;
function eq(name, got, want) {
  const a = JSON.stringify(got), b = JSON.stringify(want);
  if (a !== b) { console.error("FAIL", name, "got", got, "want", want); failed++; }
  else console.log("ok", name);
}

const donnis = {
  id: "SP8chfgvy3",
  name: "Donnis",
  email: "host@example.com",
  package: "one",
  cents: 1000,
  created_ms: now - 3 * 24 * 60 * 60 * 1000,
  paid_ms: null,
  status: "pending_payment",
  order_status: "pending",
  start_date: "2026-12-01",
  live_end: "2026-12-01",
  end_date: "2026-12-02",
  pay_url: "https://square.link/u/p0FiXEUn",
  last_reminder_ms: null,
};

eq("unpaid", isUnpaidSponsor(donnis), true);
eq("paid_ms skips", isUnpaidSponsor({ ...donnis, paid_ms: now }), false);
eq("order paid skips", isUnpaidSponsor({ ...donnis, order_status: "paid" }), false);
eq("due first time", reminderDue(donnis, now), true);
eq("not due if reminded yesterday", reminderDue({ ...donnis, last_reminder_ms: now - TWO_DAYS_MS + 1000 }, now), false);
eq("due after 2 days", reminderDue({ ...donnis, last_reminder_ms: now - TWO_DAYS_MS }, now), true);
eq("stop after 30 days", reminderDue({ ...donnis, created_ms: now - THIRTY_DAYS_MS - 1 }, now), false);
eq("still in at 30 days", reminderDue({ ...donnis, created_ms: now - THIRTY_DAYS_MS }, now), true);
eq("paid not due", reminderDue({ ...donnis, paid_ms: now }, now), false);
eq("pkg", pkgName(donnis), "One Show");
eq("dates", showDatesLabel(donnis), "Dec 1, 2026");
eq("range", showDatesLabel({ start_date: "2026-12-01", live_end: "2026-12-03" }), "Dec 1, 2026–Dec 3, 2026");
eq("not passed yet", showDatePassed(donnis, now), false);
eq("passed after live end", showDatePassed(donnis, Date.parse("2026-12-02T18:00:00Z")), true);
eq("pay link", payLink(donnis), "https://square.link/u/p0FiXEUn");
eq("fallback pay", payLink({}), "https://liveonairradiomusicreview.com/sponsor/");

const copy = sponsorPayReminderCopy(donnis, now);
eq("subject", copy.subject, "Finish your sponsorship on LIVE ON AIR Radio Music Review");
eq("has name", copy.text.includes("Donnis"), true);
eq("has package", copy.text.includes("One Show"), true);
eq("has date", copy.text.includes("Dec 1, 2026"), true);
eq("has amount", copy.text.includes("$10"), true);
eq("has link", copy.text.includes("https://square.link/u/p0FiXEUn"), true);
eq("auto", copy.text.includes("goes on the air automatically"), true);
eq("signoff", copy.text.includes("DANNYREESE70 LIVE") && copy.text.includes("Live On Air Radio Music Review"), true);
eq("no custom-song site", copy.text.toLowerCase().includes("dannyreese70.com"), false);
eq("not passed wording", copy.passed, false);

const late = sponsorPayReminderCopy(donnis, Date.parse("2026-12-03T18:00:00Z"));
eq("passed flag", late.passed, true);
eq("passed wording", late.text.includes("already passed") && late.text.includes("next available show"), true);
eq("no custom-song site late", late.text.toLowerCase().includes("dannyreese70.com"), false);

if (failed) { console.error(failed, "failed"); process.exit(1); }
console.log("all passed");
