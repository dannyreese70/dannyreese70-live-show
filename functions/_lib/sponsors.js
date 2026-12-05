// Automatic show sponsorships: packages, dates, moderation, checkout, settlement.
import { cfg, cleanText, emailOk, badText, rid, json, dateKey, ctParts, addDays, endFor, showBase, DANNY, SITE, money, esc, fmtTime, sniffVideo } from "./showcfg.js";
import { createLink } from "./showsq.js";
import { sendMail, wrap } from "./showmail.js";
import { validate, clean } from "./sponsorclean.js";

export const PACKAGES = {
  one: { id: "one", name: "One Show", cents: 1000, shows: 1 },
  three: { id: "three", name: "Three Shows", cents: 2500, shows: 3 },
  week: { id: "week", name: "One Week", cents: 4500, shows: 7 },
};

export const TABLE_SQL = `CREATE TABLE IF NOT EXISTS sponsors (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  paid_ms INTEGER,
  package TEXT NOT NULL,
  shows INTEGER NOT NULL,
  cents INTEGER NOT NULL,
  name TEXT NOT NULL,
  message TEXT,
  email TEXT,
  website TEXT,
  start_date TEXT,
  end_date TEXT,
  live_end TEXT,
  status TEXT NOT NULL,
  hold_reason TEXT,
  approve_token TEXT,
  audio_ready INTEGER DEFAULT 0,
  audio_error TEXT,
  ingest_ms INTEGER,
  business_location TEXT,
  service_area TEXT,
  is_online INTEGER DEFAULT 0,
  reminder_count INTEGER DEFAULT 0,
  last_reminder_ms INTEGER
)`;

let tableReady = false;
export async function ensureSponsorTable(env) {
  if (tableReady) return;
  try { await env.SHOWDB.prepare(TABLE_SQL).run(); } catch (e) {}
  try { await env.SHOWDB.prepare("CREATE INDEX IF NOT EXISTS idx_sponsors_order ON sponsors(order_id)").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("CREATE INDEX IF NOT EXISTS idx_sponsors_status ON sponsors(status, audio_ready, start_date, end_date)").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN business_location TEXT").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN service_area TEXT").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN is_online INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN reminder_count INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN last_reminder_ms INTEGER").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN media_kind TEXT").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN media_bytes INTEGER DEFAULT 0").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("ALTER TABLE sponsors ADD COLUMN media_type TEXT").run(); } catch (e) {}
  tableReady = true;
}

export function todayKey(now = Date.now()) {
  return dateKey(ctParts(now));
}

export function showEnded(c, now = Date.now()) {
  const p = ctParts(now);
  return now >= endFor(c, p.y, p.m, p.d);
}

export function defaultStartDate(c, now = Date.now()) {
  const p = ctParts(now);
  if (showEnded(c, now)) return dateKey(addDays(p, 1));
  return dateKey(p);
}

function validDay(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return "";
  return s;
}

export function windowFor(pkg, startDate, c, now = Date.now()) {
  const shows = pkg && pkg.shows ? pkg.shows : 1;
  const today = todayKey(now);
  let s = validDay(startDate) || defaultStartDate(c, now);
  if (s < today) s = defaultStartDate(c, now);
  if (s === today && showEnded(c, now)) s = defaultStartDate(c, now);
  const [y, m, d] = s.split("-").map(Number);
  const liveEnd = dateKey(addDays({ y, m, d }, shows - 1));
  const end = dateKey(addDays({ y, m, d }, shows)); // inclusive: day after the last paid show
  return { start: s, live_end: liveEnd, end, shows };
}

export function moderateSpot({ name, message, website } = {}) {
  const nameT = cleanText(name, 80);
  const msgT = cleanText(message, 240);
  const siteT = cleanText(website || "", 200);
  const v = validate(nameT, msgT || "placeholder");
  // Server never rejects dirty text at checkout: it is cleaned and always aired.
  return { ok: v.ok, reject: !nameT, hold: false, reasons: v.reasons || [], name: nameT, message: msgT, website: siteT };
}

function pkgLabel(pkg) {
  return pkg.name + " ($" + (pkg.cents / 100).toFixed(pkg.cents % 100 ? 2 : 0).replace(/\.00$/, "") + ")";
}

export function dateRangeLabel(start, end) {
  const fmt = (s) => {
    const [y, m, d] = String(s).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
  };
  if (!start) return "";
  if (!end || end === start) return fmt(start) + " CT";
  return fmt(start) + "–" + fmt(end) + " CT";
}

export const NATIONWIDE = "Nationwide/anywhere";

export function parsePlaceFields(b = {}) {
  const isOnline = b.is_online === true || b.is_online === 1 || b.is_online === "1" || b.is_online === "on" || b.online === true || b.online === "1" || b.online === "on";
  const business_location = cleanText(b.business_location || b.location || "", 80);
  const rawArea = cleanText(b.service_area || b.area || "", 80);
  const nat = b.nationwide === true || b.nationwide === 1 || b.nationwide === "1" || b.nationwide === "on" || b.service_nationwide === true
    || /^nationwide(\/anywhere)?$/i.test(rawArea) || /^anywhere$/i.test(rawArea);
  const service_area = nat ? NATIONWIDE : rawArea;
  const website = cleanText(b.website || b.website_url || "", 200);
  if (!isOnline && !business_location) return { ok: false, error: "Enter the city and state where the business is located, or check Online business." };
  if (business_location && badText(business_location)) return { ok: false, error: "Please keep the business location friendly." };
  if (service_area && badText(service_area)) return { ok: false, error: "Please keep the service area friendly." };
  return { ok: true, is_online: isOnline ? 1 : 0, business_location, service_area, website };
}

export function sponsorCreditLine(sp = {}) {
  const bits = [];
  if (Number(sp.is_online)) bits.push("online");
  const area = cleanText(sp.service_area || "", 80);
  if (area) {
    if (/^nationwide(\/anywhere)?$/i.test(area) || /^anywhere$/i.test(area)) bits.push("nationwide");
    else bits.push("serving " + area);
  }
  return bits.join(", ");
}

export function sponsorReadLine(sp = {}) {
  const name = cleanText(sp.name || "", 80);
  let line = cleanText(sp.message || "", 240) || (name ? ("This show is brought to you by " + name + ".") : "");
  if (!line) return "";
  const extras = [];
  if (Number(sp.is_online) && !/\bonline\b/i.test(line)) extras.push("an online business");
  const area = cleanText(sp.service_area || "", 80);
  if (area) {
    const nationwide = /^nationwide(\/anywhere)?$/i.test(area) || /^anywhere$/i.test(area);
    const already = new RegExp("serving\\s+" + area.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(line)
      || (nationwide && /serving\s+nationwide/i.test(line));
    if (!already) extras.push(nationwide ? "serving nationwide" : "serving " + area);
  }
  if (!extras.length) return line;
  if (!/[.!?]$/.test(line)) line += ".";
  const extra = extras.join(", ");
  return (line + " " + extra.charAt(0).toUpperCase() + extra.slice(1) + ".").replace(/\s+/g, " ").trim();
}

export function publicSponsor(sp) {
  const credit = sponsorCreditLine(sp);
  return {
    id: sp.id || "",
    name: sp.name || "",
    credit,
    is_online: Number(sp.is_online) ? 1 : 0,
    business_location: sp.business_location || "",
    service_area: sp.service_area || "",
    website: sp.website || "",
    read_line: sponsorReadLine(sp),
    media: publicMedia(sp),
    start_date: sp.start_date || "",
    end_date: sp.end_date || "",
  };
}

export function deskSponsor(sp, { includeEmail } = {}) {
  const out = {
    id: sp.id,
    name: sp.name || "",
    message: sp.message || "",
    package: sp.package || "",
    status: sp.status || "",
    start_date: sp.start_date || "",
    end_date: sp.end_date || "",
    live_end: sp.live_end || "",
    business_location: sp.business_location || "",
    service_area: sp.service_area || "",
    is_online: Number(sp.is_online) ? 1 : 0,
    website: sp.website || "",
    credit: sponsorCreditLine(sp),
    read_line: sponsorReadLine(sp),
    media: publicMedia(sp),
    on_air: inLiveShowWindow(sp),
    radio_day: inSponsorWindow(sp) && !inLiveShowWindow(sp),
  };
  if (includeEmail) out.email = sp.email || "";
  return out;
}

export function inSponsorWindow(sp, now = Date.now()) {
  const day = todayKey(now);
  const start = validDay(sp && sp.start_date) || "";
  const end = validDay(sp && sp.end_date) || "";
  if (!start || !end) return false;
  return start <= day && end >= day;
}

// Paid live-show days only (start through live_end). The extra end_date day is radio-only, not the next live show.
export function inLiveShowWindow(sp, now = Date.now()) {
  const day = todayKey(now);
  const start = validDay(sp && sp.start_date) || "";
  const liveEnd = validDay(sp && sp.live_end) || start;
  if (!start || !liveEnd) return false;
  return start <= day && liveEnd >= day;
}

// The only public/on-air gate is confirmed payment. hold_reason (e.g. "message" from auto-clean) never blocks a paid sponsor.
export function sponsorPaymentOk(sp, order) {
  if (!sp || !sp.paid_ms) return false;
  if (!order || order.status !== "paid") return false;
  if (String(order.sq_order_id || "").startsWith("TEST-")) return false;
  const st = String(sp.status || "");
  if (st === "pending_payment" || st === "pending") return false;
  return true;
}

export function adminSponsorLabel(sp, order) {
  if (!sponsorPaymentOk(sp, order)) {
    if (String(sp.status || "") === "held" && !sp.paid_ms) return "Unpaid — on hold";
    return "Unpaid — pending payment";
  }
  const day = todayKey();
  if (sp.start_date && sp.start_date > day) return "Paid — starts " + sp.start_date;
  if (sp.end_date && sp.end_date < day) return "Paid — ended";
  return "Paid — on the air";
}

const PAID_ON_AIR_SQL = `SELECT s.id,s.order_id,s.package,s.shows,s.cents,s.name,s.message,s.email,s.website,s.start_date,s.end_date,s.live_end,s.status,s.created_ms,s.paid_ms,s.business_location,s.service_area,s.is_online,s.hold_reason,s.audio_ready,s.media_kind,s.media_bytes,s.media_type,o.status AS order_status,o.paid_ms AS order_paid_ms,o.sq_order_id AS order_sq
FROM sponsors s
JOIN orders o ON o.id=s.order_id
WHERE s.paid_ms IS NOT NULL AND s.paid_ms>0
  AND o.status='paid'
  AND (o.sq_order_id IS NULL OR o.sq_order_id NOT LIKE 'TEST-%')
  AND s.status NOT IN ('pending_payment','pending')`;

export async function listDeskSponsors(env, now = Date.now()) {
  await ensureSponsorTable(env);
  const day = todayKey(now);
  const rows = (await env.SHOWDB.prepare(
    PAID_ON_AIR_SQL + " AND s.end_date>=? ORDER BY s.start_date, s.paid_ms, s.created_ms LIMIT 40"
  ).bind(day).all()).results || [];
  return rows.map((r) => deskSponsor(r));
}

export async function getPaidOnAirSponsor(env, id, now = Date.now()) {
  await ensureSponsorTable(env);
  const row = await env.SHOWDB.prepare(
    "SELECT s.*, o.status AS order_status, o.paid_ms AS order_paid_ms, o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id WHERE s.id=?"
  ).bind(String(id || "")).first();
  if (!row) return { ok: false, error: "Sponsor not found.", status: 404 };
  const order = { status: row.order_status, paid_ms: row.order_paid_ms, sq_order_id: row.order_sq };
  if (!sponsorPaymentOk(row, order)) return { ok: false, error: "This sponsorship is not paid yet, so it cannot be used.", status: 403 };
  if (!inLiveShowWindow(row, now)) return { ok: false, error: "This sponsorship is not in its paid live-show dates.", status: 403 };
  return { ok: true, sponsor: deskSponsor(row), read_line: sponsorReadLine(row) };
}

export async function postPaidSponsorChat(env, id, nick) {
  const gate = await getPaidOnAirSponsor(env, id);
  if (!gate.ok) return gate;
  const text = gate.read_line;
  const name = cleanText(nick || "Meg Sable", 20) || "Meg Sable";
  const origin = String(showBase(env) || "").replace(/\/$/, "");
  try {
    const r = await fetch(origin + "/chat/admin/say", {
      method: "POST",
      headers: { "content-type": "application/json", "x-tick-key": env.SHOW_TICK_KEY || "" },
      body: JSON.stringify({ nick: name, text }),
    });
    let j = {};
    try { j = await r.json(); } catch (e) { j = {}; }
    if (!r.ok || !j.ok) return { ok: false, error: "Chat could not post that right now.", status: 502 };
    return { ok: true, posted: true, read_line: text };
  } catch (e) {
    return { ok: false, error: "Chat could not post that right now.", status: 502 };
  }
}

export async function activeSponsorNames(env, now = Date.now()) {
  await ensureSponsorTable(env);
  const day = todayKey(now);
  const rows = (await env.SHOWDB.prepare(
    "SELECT s.id,s.name,s.business_location,s.service_area,s.is_online,s.website,s.message,s.start_date,s.end_date,s.media_kind,s.media_bytes,s.media_type FROM sponsors s JOIN orders o ON o.id=s.order_id WHERE s.paid_ms IS NOT NULL AND s.paid_ms>0 AND o.status='paid' AND (o.sq_order_id IS NULL OR o.sq_order_id NOT LIKE 'TEST-%') AND s.status NOT IN ('pending_payment','pending','ended') AND s.start_date<=? AND COALESCE(NULLIF(s.live_end,''), s.start_date)>=? ORDER BY s.paid_ms, s.created_ms"
  ).bind(day, day).all()).results || [];
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const n = (r.name || "").trim();
    if (!n || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    out.push(publicSponsor({ ...r, name: n }));
  }
  return out;
}

export async function handleSponsorCheckout(env, request) {
  await ensureSponsorTable(env);
  try { await env.SHOWDB.prepare("ALTER TABLE orders ADD COLUMN ref TEXT").run(); } catch (e) {}
  let b = {};
  const ct = (request.headers.get("content-type") || "");
  try {
    if (ct.includes("application/json")) b = await request.json();
    else {
      const f = await request.formData();
      b = Object.fromEntries([...f.keys()].map((k) => [k, f.get(k)]));
    }
  } catch (e) {
    return json({ ok: false, error: "Please try again." }, 400);
  }
  if (b.hp_website || b.company || b.website_hp) return json({ ok: true, pay_url: "/" });
  const pkg = PACKAGES[String(b.package || b.product || "")];
  if (!pkg) return json({ ok: false, error: "Pick a sponsor package." }, 400);
  const email = String(b.email || "").trim().toLowerCase();
  if (!emailOk(email)) return json({ ok: false, error: "Enter a valid email." }, 400);
  const rawName = cleanText(b.name || b.sponsor, 80);
  const rawMsg = cleanText(b.message, 240);
  const place = parsePlaceFields(b);
  if (!place.ok) return json({ ok: false, error: place.error }, 400);
  const siteT = place.website;
  if (!rawName) return json({ ok: false, error: "Enter the sponsor name as it should be said on the air." }, 400);
  if (!rawMsg) return json({ ok: false, error: "Enter a short message to say on the air." }, 400);
  const washed = clean(rawName, rawMsg);
  const c = await cfg(env);
  const win = windowFor(pkg, b.start || b.start_date, c);
  const now = Date.now();
  const id = "SP" + rid(8);
  const ord = "ORD" + rid(8);
  const token = rid(16);
  const status = "pending_payment";
  const rawRef = String(b.ref || b.referral || "").trim().toLowerCase();
  const sponsorRef = /^[a-z0-9_-]{1,20}$/.test(rawRef) ? rawRef : "";
  const answers = {
    sponsor_id: id,
    name: washed.name,
    message: washed.message,
    website: siteT,
    business_location: place.business_location,
    service_area: place.service_area,
    is_online: place.is_online,
    start: win.start,
    live_end: win.live_end,
    end: win.end,
    shows: pkg.shows,
    cleaned: !!washed.cleaned,
    clean_notes: washed.cleaned ? (washed.usedFriend ? "name" : "") + (washed.usedDefault ? (washed.usedFriend ? ", message" : "message") : (washed.notes || []).join(", ")) : "",
    ref: sponsorRef || undefined,
  };
  await env.SHOWDB.prepare(
    "INSERT INTO orders(id,kind,product,cents,email,name,sub_id,answers,status,created_ms,ref) VALUES(?,?,?,?,?,?,?,?,'pending',?,?)"
  ).bind(ord, "sponsor", pkg.id, pkg.cents, email, washed.name, id, JSON.stringify(answers), now, sponsorRef || null).run();
  await env.SHOWDB.prepare(
    "INSERT INTO sponsors(id,order_id,created_ms,package,shows,cents,name,message,email,website,start_date,end_date,live_end,status,hold_reason,approve_token,audio_ready,business_location,service_area,is_online) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?)"
  ).bind(id, ord, now, pkg.id, pkg.shows, pkg.cents, washed.name, washed.message, email, siteT || null, win.start, win.end, win.live_end, status, washed.cleaned ? (answers.clean_notes || "cleaned") : null, token, place.business_location || null, place.service_area || null, place.is_online).run();
  const origin = showBase(env);
  const thanks = `${origin}/thanks/?o=${ord}`;
  const label = "LIVE ON AIR Radio Music Review: " + pkg.name + " sponsor";
  try {
    const link = await createLink(env, { ref: ord, name: label, cents: pkg.cents, email, redirect: thanks });
    await env.SHOWDB.prepare("UPDATE orders SET pay_url=?, sq_order_id=? WHERE id=?").bind(link.url, link.sq_order_id, ord).run();
    const file = (b.media && typeof b.media.arrayBuffer === "function") ? b.media : ((b.logo && typeof b.logo.arrayBuffer === "function") ? b.logo : null);
    if (file) {
      const spRow = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(id).first();
      const up = await saveSponsorMedia(env, spRow, file, { duration_s: b.duration_s || b.duration });
      if (!up.ok) {
        await env.SHOWDB.prepare("DELETE FROM orders WHERE id=?").bind(ord).run();
        await env.SHOWDB.prepare("DELETE FROM sponsors WHERE id=?").bind(id).run();
        try { await env.SHOWAUDIO.delete(mediaKey(id)); } catch (e2) {}
        return json({ ok: false, error: up.error }, up.status || 400);
      }
    }
    return json({ ok: true, pay_url: link.url, order: ord, sponsor: id, start: win.start, end: win.end, live_end: win.live_end, cleaned: !!washed.cleaned, manage: `${origin}/sponsor/?edit=1&id=${encodeURIComponent(id)}` });
  } catch (e) {
    await env.SHOWDB.prepare("DELETE FROM orders WHERE id=?").bind(ord).run();
    await env.SHOWDB.prepare("DELETE FROM sponsors WHERE id=?").bind(id).run();
    return json({ ok: false, error: "Payment is not available right now. Please try again in a few minutes." }, 502);
  }
}

async function mailNewSponsor(env, sp, paid) {
  const pkg = PACKAGES[sp.package] || { name: sp.package, cents: sp.cents };
  const range = dateRangeLabel(sp.start_date, sp.end_date);
  const cleaned = !!(sp.hold_reason && String(sp.hold_reason).trim()) || !!(sp.clean_notes);
  const bits = [
    `<p><b>${esc(sp.name)}</b> paid ${money(sp.cents)} for <b>${esc(pkg.name)}</b>.</p>`,
    `<p>On-air name: ${esc(sp.name)}<br>Message: ${esc(sp.message || "(default brought-to-you-by line)")}<br>Location: ${esc(sp.is_online ? "Online business" : (sp.business_location || ""))}${sp.service_area ? "<br>Service area: " + esc(sp.service_area) : ""}<br>On-air line: ${esc(sponsorReadLine(sp))}<br>Dates: ${esc(range)} (live shows ${esc(sp.start_date)}–${esc(sp.live_end)}; on the radio until ${esc(sp.end_date)}).<br>Email: ${esc(sp.email || "")}${sp.website ? "<br>Website: " + esc(sp.website) : ""}</p>`,
    `<p>The on-air spot is being made and will play by itself. You do not need to do anything.</p>`,
  ];
  if (cleaned) bits.push(`<p>The on-air text was cleaned automatically before it was scheduled.</p>`);
  const subject = "New sponsor: " + sp.name + " — " + pkg.name + " " + money(sp.cents);
  await sendMail(env, { to: DANNY, subject, html: wrap(bits.join("")) });
  if (paid && sp.email) {
    const manage = `${showBase(env)}/sponsor/?edit=1&id=${encodeURIComponent(sp.id)}`;
    const buyer = `<p>Hi,</p><p>Thank you for sponsoring <b>LIVE ON AIR Radio Music Review</b>, live internet radio, streaming worldwide.</p><p>Your “brought to you by ${esc(sp.name)}” spot is set for ${esc(range)}. It plays during the live show${pkg.shows > 1 ? "s" : ""} and on the radio until the next show after your last paid date.</p><p>Want to add or change your logo, short video, message, or website? Use your email and sponsor ID <b>${esc(sp.id)}</b> here (no extra payment): <a href="${manage}">${esc(manage)}</a></p>`;
    await sendMail(env, { to: sp.email, subject: "You're a sponsor on LIVE ON AIR Radio Music Review", html: wrap(buyer), replyTo: DANNY });
  }
}

export async function settleSponsor(env, orderRow, now = Date.now()) {
  await ensureSponsorTable(env);
  const id = orderRow.sub_id || (() => { try { return JSON.parse(orderRow.answers || "{}").sponsor_id; } catch (e) { return ""; } })();
  let sp = id ? await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(id).first() : await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE order_id=?").bind(orderRow.id).first();
  if (!sp) return { settled: true, missing: true };
  if (sp.status !== "pending_payment" && sp.status !== "pending" && sp.status !== "held") return { already: true };
  const c = await cfg(env);
  const pkg = PACKAGES[sp.package] || { id: sp.package, name: sp.package, cents: sp.cents, shows: sp.shows || 1 };
  const today = todayKey(now);
  const start = validDay(sp.start_date);
  const needsShift = !start || start < today || (start === today && showEnded(c, now));
  if (needsShift) {
    const win = windowFor(pkg, null, c, now);
    await env.SHOWDB.prepare("UPDATE sponsors SET status=?, paid_ms=?, start_date=?, end_date=?, live_end=? WHERE id=?")
      .bind("paid", now, win.start, win.end, win.live_end, sp.id).run();
    if (sp.order_id) {
      const ord = await env.SHOWDB.prepare("SELECT answers FROM orders WHERE id=?").bind(sp.order_id).first();
      if (ord) {
        let a = {};
        try { a = JSON.parse(ord.answers || "{}"); } catch (e) { a = {}; }
        a.start = win.start; a.end = win.end; a.live_end = win.live_end;
        await env.SHOWDB.prepare("UPDATE orders SET answers=? WHERE id=?").bind(JSON.stringify(a), sp.order_id).run();
      }
    }
  } else {
    await env.SHOWDB.prepare("UPDATE sponsors SET status=?, paid_ms=? WHERE id=?").bind("paid", now, sp.id).run();
  }
  sp = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(sp.id).first();
  await mailNewSponsor(env, sp, true);
  return { settled: true, sponsor: sp.id, status: "paid" };
}

export async function pendingForIngest(env) {
  await ensureSponsorTable(env);
  const rows = (await env.SHOWDB.prepare(
    "SELECT s.id,s.order_id,s.package,s.shows,s.cents,s.name,s.message,s.email,s.website,s.start_date,s.end_date,s.live_end,s.status,s.paid_ms,s.business_location,s.service_area,s.is_online FROM sponsors s JOIN orders o ON o.id=s.order_id WHERE s.paid_ms IS NOT NULL AND s.paid_ms>0 AND o.status='paid' AND (o.sq_order_id IS NULL OR o.sq_order_id NOT LIKE 'TEST-%') AND s.status NOT IN ('pending_payment','pending','ended') AND IFNULL(s.audio_ready,0)=0 ORDER BY s.paid_ms, s.created_ms LIMIT 20"
  ).all()).results || [];
  return rows.map((r) => ({ ...r, read_line: sponsorReadLine(r) }));
}

export async function markIngested(env, id, ok, err) {
  await ensureSponsorTable(env);
  const sp = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(String(id || "")).first();
  if (!sp) return { ok: false, error: "not found" };
  if (ok) {
    await env.SHOWDB.prepare("UPDATE sponsors SET status='live', audio_ready=1, ingest_ms=?, audio_error=NULL WHERE id=?").bind(Date.now(), sp.id).run();
    return { ok: true, id: sp.id, status: "live" };
  }
  await env.SHOWDB.prepare("UPDATE sponsors SET audio_error=? WHERE id=?").bind(String(err || "ingest failed").slice(0, 200), sp.id).run();
  return { ok: false, id: sp.id, error: "logged" };
}

export async function handleSponsorReview(env, request) {
  return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Sponsorships</title><body style="font:18px/1.5 system-ui,sans-serif;max-width:36rem;margin:2rem auto;padding:0 1rem"><h1>No approval needed</h1><p>Sponsorships go on the air automatically. You do not need to approve or reject anything.</p><p><a href="${SITE}/sponsor/">Sponsor page</a></p>`, { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store" } });
}

export async function sponsorStatusExtra(ord) {
  if (!ord || ord.kind !== "sponsor") return null;
  let a = {};
  try { a = JSON.parse(ord.answers || "{}"); } catch (e) {}
  return {
    id: a.sponsor_id || ord.sub_id || "",
    name: ord.name || a.name || "",
    package: ord.product,
    start: a.start || "",
    end: a.end || "",
    live_end: a.live_end || "",
    cleaned: !!a.cleaned,
    business_location: a.business_location || "",
    service_area: a.service_area || "",
    is_online: a.is_online ? 1 : 0,
    website: a.website || "",
  };
}

export async function listAdminSponsors(env) {
  await ensureSponsorTable(env);
  const rows = (await env.SHOWDB.prepare(
    "SELECT s.id,s.order_id,s.package,s.shows,s.cents,s.name,s.message,s.email,s.website,s.start_date,s.end_date,s.live_end,s.status,s.created_ms,s.paid_ms,s.business_location,s.service_area,s.is_online,s.hold_reason,s.media_kind,s.media_bytes,s.media_type,o.status AS order_status,o.paid_ms AS order_paid_ms,o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id ORDER BY s.created_ms DESC LIMIT 80"
  ).all()).results || [];
  return rows.map((r) => {
    const order = { status: r.order_status, paid_ms: r.order_paid_ms, sq_order_id: r.order_sq };
    const out = deskSponsor(r, { includeEmail: true });
    out.paid = sponsorPaymentOk(r, order);
    out.order_status = r.order_status || "";
    out.label = adminSponsorLabel(r, order);
    return out;
  });
}

export async function updateSponsorPlace(env, b = {}) {
  await ensureSponsorTable(env);
  const id = String(b.id || "").trim();
  if (!id) return { ok: false, error: "Missing sponsor." };
  const sp = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(id).first();
  if (!sp) return { ok: false, error: "Sponsor not found." };
  const place = parsePlaceFields({
    business_location: b.business_location,
    service_area: b.service_area,
    nationwide: b.nationwide,
    is_online: b.is_online,
    website: b.website != null ? b.website : sp.website,
  });
  if (!place.ok) return place;
  await env.SHOWDB.prepare("UPDATE sponsors SET business_location=?, service_area=?, is_online=?, website=? WHERE id=?")
    .bind(place.business_location || null, place.service_area || null, place.is_online, place.website || null, id).run();
  if (sp.order_id) {
    const ord = await env.SHOWDB.prepare("SELECT answers FROM orders WHERE id=?").bind(sp.order_id).first();
    if (ord) {
      let a = {};
      try { a = JSON.parse(ord.answers || "{}"); } catch (e) { a = {}; }
      a.business_location = place.business_location;
      a.service_area = place.service_area;
      a.is_online = place.is_online;
      a.website = place.website;
      await env.SHOWDB.prepare("UPDATE orders SET answers=? WHERE id=?").bind(JSON.stringify(a), sp.order_id).run();
    }
  }
  const next = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(id).first();
  return { ok: true, sponsor: deskSponsor(next, { includeEmail: true }) };
}


export const SPONSOR_LOGO_MAX = 5 * 1024 * 1024;
export const SPONSOR_VIDEO_MAX = 25 * 1024 * 1024;
export const SPONSOR_VIDEO_MAX_S = 30;
export const mediaKey = (id) => "sponsor-media:" + String(id || "");

function sniffLogo(u) {
  if (!u || u.length < 12) return null;
  if (u[0] === 0xff && u[1] === 0xd8) return "image/jpeg";
  if (u[0] === 0x89 && u[1] === 0x50) return "image/png";
  if (u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57) return "image/webp";
  return null;
}

export function publicMedia(sp) {
  if (!sp || !Number(sp.media_bytes) || !sp.media_kind) return null;
  return {
    kind: sp.media_kind === "video" ? "video" : "logo",
    type: sp.media_type || "",
    url: "/api/show/sponsor-media/" + encodeURIComponent(sp.id),
  };
}

export async function endExpiredSponsors(env, now = Date.now()) {
  await ensureSponsorTable(env);
  const day = todayKey(now);
  try {
    await env.SHOWDB.prepare("UPDATE sponsors SET status='ended' WHERE paid_ms IS NOT NULL AND paid_ms>0 AND end_date<? AND status IN ('paid','live')").bind(day).run();
  } catch (e) {}
}

export async function expiredSponsorIds(env, now = Date.now()) {
  await ensureSponsorTable(env);
  const day = todayKey(now);
  const rows = (await env.SHOWDB.prepare(
    "SELECT id FROM sponsors WHERE paid_ms IS NOT NULL AND paid_ms>0 AND end_date<? AND status IN ('paid','live','ended')"
  ).bind(day).all()).results || [];
  return rows.map((r) => r.id).filter(Boolean);
}

function parseLookupRef(raw) {
  const s = String(raw || "").trim();
  if (!s) return {};
  try {
    const u = new URL(s, "https://liveonairradiomusicreview.com");
    const id = u.searchParams.get("id") || u.searchParams.get("sponsor") || "";
    const o = u.searchParams.get("o") || u.searchParams.get("ord") || u.searchParams.get("order") || "";
    const tok = u.searchParams.get("t") || u.searchParams.get("token") || "";
    if (id || o || tok) return { id: id.trim(), order: o.trim(), token: tok.trim() };
    const path = u.pathname || "";
    const m = path.match(/\b(SP[a-z0-9]{6,16}|ORD[a-z0-9]{6,16})\b/i);
    if (m) return { [m[1].toUpperCase().startsWith("ORD") ? "order" : "id"]: m[1] };
  } catch (e) {}
  if (/^SP[a-z0-9]{6,16}$/i.test(s)) return { id: s };
  if (/^ORD[a-z0-9]{6,16}$/i.test(s)) return { order: s };
  return { raw: s };
}

export async function findSponsorForUpdate(env, b = {}) {
  await ensureSponsorTable(env);
  await endExpiredSponsors(env);
  const email = String(b.email || "").trim().toLowerCase();
  const parsed = parseLookupRef(b.id || b.sponsor || b.lookup || b.ref || b.link || "");
  const id = String(b.sponsor_id || parsed.id || "").trim();
  const order = String(b.order || b.order_id || parsed.order || "").trim();
  const token = String(b.token || b.t || parsed.token || "").trim();
  let row = null;
  if (id) row = await env.SHOWDB.prepare("SELECT s.*, o.status AS order_status, o.paid_ms AS order_paid_ms, o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id WHERE s.id=?").bind(id).first();
  else if (order) row = await env.SHOWDB.prepare("SELECT s.*, o.status AS order_status, o.paid_ms AS order_paid_ms, o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id WHERE s.order_id=?").bind(order).first();
  else if (token) row = await env.SHOWDB.prepare("SELECT s.*, o.status AS order_status, o.paid_ms AS order_paid_ms, o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id WHERE s.approve_token=?").bind(token).first();
  if (!row) return { ok: false, error: "We could not find that sponsorship. Check the email and the sponsor ID or receipt link.", status: 404 };
  const orderObj = { status: row.order_status, paid_ms: row.order_paid_ms, sq_order_id: row.order_sq };
  if (!sponsorPaymentOk(row, orderObj)) return { ok: false, error: "This sponsorship is not paid yet, so it cannot be updated here.", status: 403 };
  if (token && row.approve_token && token === row.approve_token) return { ok: true, sponsor: row };
  if (email && String(row.email || "").toLowerCase() === email) return { ok: true, sponsor: row };
  return { ok: false, error: "That email does not match this sponsorship.", status: 403 };
}

export async function saveSponsorMedia(env, sp, file, extra = {}) {
  if (!sp || !sp.id) return { ok: false, error: "Missing sponsor.", status: 400 };
  if (!file || typeof file.arrayBuffer !== "function") return { ok: false, error: "Choose a logo (PNG, JPG, or WebP) or a short video (MP4 or WebM).", status: 400 };
  const name = file.name || "";
  const mime = String(file.type || "");
  const buf = await file.arrayBuffer();
  const u = new Uint8Array(buf.slice(0, 24));
  const logoType = sniffLogo(u);
  const videoType = sniffVideo(u) || (/^video\/(mp4|webm)$/i.test(mime) ? mime.split(";")[0].trim() : null);
  const looksVideo = !!videoType && /mp4|webm/i.test(videoType + " " + name + " " + mime);
  const looksLogo = !!logoType;
  if (looksVideo && looksLogo) { /* ftyp could be mp4 image-like; prefer named/mime */ }
  let kind = null, type = null;
  if (looksLogo && !/\.(mp4|webm)$/i.test(name) && !/^video\//i.test(mime)) { kind = "logo"; type = logoType; }
  else if (looksVideo || /\.(mp4|webm)$/i.test(name) || /^video\/(mp4|webm)/i.test(mime)) { kind = "video"; type = videoType || "video/mp4"; }
  else if (looksLogo) { kind = "logo"; type = logoType; }
  else return { ok: false, error: "Use a PNG, JPG, or WebP logo, or an MP4 or WebM video.", status: 400 };
  if (kind === "logo" && buf.byteLength > SPONSOR_LOGO_MAX) return { ok: false, error: "That logo is too big (limit 5 MB).", status: 400 };
  if (kind === "video" && buf.byteLength > SPONSOR_VIDEO_MAX) return { ok: false, error: "That video is too big (limit 25 MB).", status: 400 };
  if (kind === "video") {
    const dur = parseFloat(extra.duration_s || extra.duration || "");
    if (Number.isFinite(dur) && dur > SPONSOR_VIDEO_MAX_S) return { ok: false, error: "Keep the video to about 30 seconds or less.", status: 400 };
  }
  const key = mediaKey(sp.id);
  if (sp.media_bytes) { try { await env.SHOWAUDIO.delete(key); } catch (e) {} }
  await env.SHOWAUDIO.put(key, buf, { metadata: { type } });
  await env.SHOWDB.prepare("UPDATE sponsors SET media_kind=?, media_bytes=?, media_type=? WHERE id=?").bind(kind, buf.byteLength, type, sp.id).run();
  const next = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(sp.id).first();
  return { ok: true, sponsor: deskSponsor(next, { includeEmail: false }), media: publicMedia(next) };
}

export async function updatePaidSponsor(env, b, file) {
  const found = await findSponsorForUpdate(env, b);
  if (!found.ok) return found;
  const sp = found.sponsor;
  const patch = {};
  if (b.message != null && String(b.message).trim() !== "") {
    const rawMsg = cleanText(b.message, 240);
    if (!rawMsg) return { ok: false, error: "Enter a short message to say on the air.", status: 400 };
    const washed = clean(sp.name, rawMsg);
    patch.message = washed.message;
  }
  if (b.website != null) {
    const siteT = cleanText(b.website || b.website_url || "", 200);
    if (siteT && badText(siteT)) return { ok: false, error: "Please keep the website friendly.", status: 400 };
    patch.website = siteT || null;
  }
  if (patch.message != null || patch.website !== undefined) {
    const msg = patch.message != null ? patch.message : sp.message;
    const web = patch.website !== undefined ? patch.website : sp.website;
    const resetAudio = patch.message != null && patch.message !== sp.message;
    await env.SHOWDB.prepare("UPDATE sponsors SET message=?, website=?" + (resetAudio ? ", audio_ready=0, status=CASE WHEN status='ended' THEN status ELSE 'paid' END" : "") + " WHERE id=?")
      .bind(msg, web, sp.id).run();
  }
  if (file) {
    const latest = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(sp.id).first();
    const up = await saveSponsorMedia(env, latest, file, b);
    if (!up.ok) return up;
  }
  const next = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(sp.id).first();
  return { ok: true, sponsor: deskSponsor(next), media: publicMedia(next), ended: next.status === "ended", on_air: inLiveShowWindow(next) };
}

export async function handleSponsorLookup(env, request) {
  let b = {};
  try { b = await request.json(); } catch (e) { b = {}; }
  const found = await findSponsorForUpdate(env, b);
  if (!found.ok) return json({ ok: false, error: found.error }, found.status || 400);
  const sp = found.sponsor;
  return json({
    ok: true,
    sponsor: {
      id: sp.id,
      name: sp.name,
      message: sp.message || "",
      website: sp.website || "",
      package: sp.package,
      start_date: sp.start_date,
      end_date: sp.end_date,
      live_end: sp.live_end,
      media: publicMedia(sp),
      on_air: inLiveShowWindow(sp),
      radio_day: inSponsorWindow(sp) && !inLiveShowWindow(sp),
    },
  });
}

export async function handleSponsorUpdate(env, request) {
  let b = {}, file = null;
  const ct = (request.headers.get("content-type") || "");
  try {
    if (ct.includes("application/json")) b = await request.json();
    else {
      const f = await request.formData();
      b = Object.fromEntries([...f.keys()].map((k) => [k, f.get(k)]));
      file = (b.media && typeof b.media.arrayBuffer === "function") ? b.media : ((b.logo && typeof b.logo.arrayBuffer === "function") ? b.logo : null);
    }
  } catch (e) {
    return json({ ok: false, error: "Please try again." }, 400);
  }
  if (b.hp_website || b.company || b.website_hp) return json({ ok: true });
  const r = await updatePaidSponsor(env, b, file);
  if (!r.ok) return json({ ok: false, error: r.error }, r.status || 400);
  return json(r);
}

export async function handleStaffSponsorMedia(env, request) {
  await ensureSponsorTable(env);
  let id = "", file = null, duration_s = "";
  const ct = (request.headers.get("content-type") || "");
  try {
    if (ct.includes("application/json")) {
      return json({ ok: false, error: "Upload the file as a form, not JSON." }, 400);
    }
    const f = await request.formData();
    id = String(f.get("id") || "").trim();
    file = f.get("media") || f.get("file") || f.get("logo") || f.get("video");
    duration_s = f.get("duration_s") || f.get("duration") || "";
  } catch (e) {
    return json({ ok: false, error: "Please try again." }, 400);
  }
  if (!id) return json({ ok: false, error: "Missing sponsor." }, 400);
  const sp = await env.SHOWDB.prepare("SELECT * FROM sponsors WHERE id=?").bind(id).first();
  if (!sp) return json({ ok: false, error: "Sponsor not found." }, 404);
  const up = await saveSponsorMedia(env, sp, file, { duration_s });
  if (!up.ok) return json({ ok: false, error: up.error }, up.status || 400);
  return json(up);
}

export async function serveSponsorMedia(env, request, id) {
  await ensureSponsorTable(env);
  await endExpiredSponsors(env);
  const row = await env.SHOWDB.prepare(
    "SELECT s.*, o.status AS order_status, o.paid_ms AS order_paid_ms, o.sq_order_id AS order_sq FROM sponsors s LEFT JOIN orders o ON o.id=s.order_id WHERE s.id=?"
  ).bind(String(id || "")).first();
  if (!row || !Number(row.media_bytes)) return new Response("Not found", { status: 404 });
  const order = { status: row.order_status, paid_ms: row.order_paid_ms, sq_order_id: row.order_sq };
  if (!sponsorPaymentOk(row, order) || !inLiveShowWindow(row) || row.status === "ended") {
    return new Response("Not available", { status: 404, headers: { "cache-control": "no-store" } });
  }
  const meta = await env.SHOWAUDIO.getWithMetadata(mediaKey(row.id), "arrayBuffer");
  const buf = meta && meta.value;
  if (!buf) return new Response("Not found", { status: 404 });
  const type = row.media_type || (meta.metadata && meta.metadata.type) || (row.media_kind === "video" ? "video/mp4" : "image/jpeg");
  const h = { "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "x-robots-tag": "noindex" };
  const rg = request.headers.get("range");
  if (rg) {
    const m = rg.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      let s = m[1] === "" ? Math.max(0, buf.byteLength - parseInt(m[2], 10)) : parseInt(m[1], 10);
      let e = m[1] === "" || m[2] === "" ? buf.byteLength - 1 : Math.min(parseInt(m[2], 10), buf.byteLength - 1);
      if (s >= buf.byteLength || s > e) return new Response(null, { status: 416, headers: { "content-range": `bytes */${buf.byteLength}` } });
      return new Response(buf.slice(s, e + 1), { status: 206, headers: { ...h, "content-range": `bytes ${s}-${e}/${buf.byteLength}`, "content-length": String(e - s + 1) } });
    }
  }
  return new Response(buf, { headers: { ...h, "content-length": String(buf.byteLength) } });
}
