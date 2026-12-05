// Unpaid sponsorship reminders: every 2 days for 30 days after signup, then stop.
import { emailOk, money, esc, SITE, DANNY, dateKey, ctParts, setSetting } from "./showcfg.js";
import { sendMail, wrap, mailStatus } from "./showmail.js";

export const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

const PKG_NAME = { one: "One Show", three: "Three Shows", week: "One Week" };

export function pkgName(sp) {
  if (sp && PKG_NAME[sp.package]) return PKG_NAME[sp.package];
  return (sp && sp.package) ? String(sp.package) : "sponsorship";
}

export function fmtDay(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

export function showDatesLabel(sp) {
  const start = fmtDay(sp && sp.start_date);
  const last = fmtDay((sp && (sp.live_end || sp.start_date)) || "");
  if (!start) return "";
  if (!last || last === start) return start;
  return start + "–" + last;
}

export function showDatePassed(sp, now = Date.now()) {
  const last = (sp && (sp.live_end || sp.start_date)) || "";
  if (!last) return false;
  return last < dateKey(ctParts(now));
}

export function isUnpaidSponsor(sp) {
  if (!sp) return false;
  if (sp.paid_ms) return false;
  const ost = String(sp.order_status || "");
  if (ost === "paid") return false;
  return true;
}

export function reminderDue(sp, now = Date.now()) {
  if (!isUnpaidSponsor(sp)) return false;
  const created = parseInt(sp.created_ms, 10) || 0;
  if (!created || created < now - THIRTY_DAYS_MS) return false;
  const last = parseInt(sp.last_reminder_ms, 10) || 0;
  if (last && now - last < TWO_DAYS_MS) return false;
  return true;
}

export function payLink(sp) {
  const url = String((sp && sp.pay_url) || "").trim();
  if (/^https:\/\//i.test(url)) return url;
  return SITE + "/sponsor/";
}

export function sponsorPayReminderCopy(sp, now = Date.now()) {
  const name = String((sp && sp.name) || "your business").trim() || "your business";
  const pkg = pkgName(sp);
  const dates = showDatesLabel(sp);
  const amt = money((sp && sp.cents) || 0);
  const passed = showDatePassed(sp, now);
  const link = payLink(sp);
  const dateLine = dates ? (passed ? `Date: ${dates} (that show date has already passed)` : `Date: ${dates}`) : "";
  const subject = "Finish your sponsorship on LIVE ON AIR Radio Music Review";
  const autoLine = passed
    ? "You can still pay. Once you do, your spot will go on the air automatically on the next available show."
    : "Once you pay, your spot goes on the air automatically.";
  const lines = [
    "Hi,",
    "",
    `You started a sponsorship for ${name} on LIVE ON AIR Radio Music Review, but we have not received the payment yet.`,
    "",
    `Package: ${pkg}`,
  ];
  if (dateLine) lines.push(dateLine);
  lines.push(
    `Amount: ${amt}`,
    "",
    autoLine,
    "You can finish paying at this link:",
    link,
    "",
    "Thanks,",
    "DANNYREESE70 LIVE",
    "Live On Air Radio Music Review",
  );
  const text = lines.join("\n");
  const btn = `<p><a href="${esc(link)}" style="background:#ffc107;color:#000;padding:12px 18px;text-decoration:none;font-weight:bold;border-radius:6px;display:inline-block">Finish payment</a></p>`;
  const htmlInner = [
    "<p>Hi,</p>",
    `<p>You started a sponsorship for <b>${esc(name)}</b> on <b>LIVE ON AIR Radio Music Review</b>, but we have not received the payment yet.</p>`,
    `<p>Package: <b>${esc(pkg)}</b><br>${dateLine ? esc(dateLine) + "<br>" : ""}Amount: <b>${esc(amt)}</b></p>`,
    `<p>${esc(autoLine)}</p>`,
    btn,
    "<p>Thanks,<br>DANNYREESE70 LIVE<br>Live On Air Radio Music Review</p>",
  ].join("");
  return { subject, text, html: wrap(htmlInner), link, passed };
}

async function ensureReminderCols(env) {
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN reminder_count INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN last_reminder_ms INTEGER").run(); } catch (e) {}
}

export async function mailSponsorPayReminder(env, sp, now = Date.now()) {
  const copy = sponsorPayReminderCopy(sp, now);
  return mailStatus(env, { to: sp.email, subject: copy.subject, html: copy.html, text: copy.text, replyTo: DANNY });
}

export async function sendUnpaidSponsorReminders(env, now = Date.now()) {
  if (!env || !env.SHOWDB) return { ok: false, sent: [], skipped: [], errors: [{ error: "no db" }] };
  if (!env.BREVO_API_KEY) return { ok: false, sent: [], skipped: [], errors: [{ error: "no mail key" }] };
  await ensureReminderCols(env);
  const cutoffCreated = now - THIRTY_DAYS_MS;
  const cutoffRemind = now - TWO_DAYS_MS;
  let rows = [];
  try {
    rows = (await env.SHOWDB.prepare(
      `SELECT s.id, s.order_id, s.created_ms, s.paid_ms, s.package, s.shows, s.cents, s.name,
              s.email, s.start_date, s.end_date, s.live_end, s.status,
              IFNULL(s.reminder_count, 0) AS reminder_count, s.last_reminder_ms,
              o.status AS order_status, o.pay_url, o.paid_ms AS order_paid_ms, o.sq_order_id
       FROM sponsors s
       LEFT JOIN orders o ON o.id = s.order_id
       WHERE s.created_ms >= ?
         AND (s.paid_ms IS NULL OR s.paid_ms = 0)
         AND (o.status IS NULL OR o.status != 'paid')
         AND (s.last_reminder_ms IS NULL OR s.last_reminder_ms = 0 OR s.last_reminder_ms <= ?)
       ORDER BY s.created_ms
       LIMIT 20`
    ).bind(cutoffCreated, cutoffRemind).all()).results || [];
  } catch (e) {
    return { ok: false, sent: [], skipped: [], errors: [{ error: "query failed" }] };
  }

  const sent = [];
  const skipped = [];
  const errors = [];
  for (const row of rows) {
    if (!reminderDue(row, now)) { skipped.push({ id: row.id, reason: "not due" }); continue; }
    if (!emailOk(row.email)) { skipped.push({ id: row.id, reason: "no email" }); continue; }
    const prevLast = row.last_reminder_ms || 0;
    const prevCount = parseInt(row.reminder_count, 10) || 0;
    let claimed = false;
    try {
      const claim = await env.SHOWDB.prepare(
        `UPDATE sponsors SET last_reminder_ms=?, reminder_count=?
         WHERE id=? AND (paid_ms IS NULL OR paid_ms=0)
           AND (last_reminder_ms IS NULL OR last_reminder_ms=0 OR last_reminder_ms<=?)`
      ).bind(now, prevCount + 1, row.id, cutoffRemind).run();
      claimed = !!(claim && claim.meta && claim.meta.changes > 0);
    } catch (e) {
      errors.push({ id: row.id, status: "claim failed" });
      continue;
    }
    if (!claimed) { skipped.push({ id: row.id, reason: "claimed" }); continue; }
    let status = "error";
    try {
      status = await mailSponsorPayReminder(env, row, now);
    } catch (e) {
      status = "error send failed";
    }
    if (status !== "sent") {
      try {
        await env.SHOWDB.prepare("UPDATE sponsors SET last_reminder_ms=?, reminder_count=? WHERE id=?")
          .bind(prevLast || null, prevCount, row.id).run();
      } catch (e) {}
      errors.push({ id: row.id, status });
    } else {
      sent.push({ id: row.id, to: row.email, status });
    }
  }
  try {
    await setSetting(env, "sponsor_remind_last", JSON.stringify({ at: now, sent: sent.length, skipped: skipped.length, errors: errors.length }));
  } catch (e) {}
  return { ok: errors.length === 0, sent, skipped, errors };
}
