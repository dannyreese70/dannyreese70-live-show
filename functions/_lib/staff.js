// Host / co-host staff sessions, Meg payouts, and staff gates.
// Preview-only behavior uses STAFF_PREVIEW=1. Production turns staff on with CHAT_STAFF=1
// and a real STAFF_SECRET (no preview fallback). STAFF_PREVIEW must stay unset on production
// so /show/ on dannyreese70.com / pages.dev still redirects to the show site.

export const STAFF_COOKIE = "__Host-dr70staff";
export const VIEW_COOKIE = "__Host-dr70view";
export const VIEW_MAX_AGE = 2 * 3600;
export const HOST_NAME = "DANNYREESE70";
export const HOST_BADGE = "🎙️ HOST";
export const COHOST_BADGE = "⭐ CO-HOST";
export const DEFAULT_COHOST_NAME = "Meg Sable";
export const MEG_SHARE_NUM = 1;
export const MEG_SHARE_DEN = 3;
export const MEG_REF = "meg";
export const MEG_EMAILS = []; // populate from env/config; do not commit personal inboxes
export const PAYOUT_METHODS = ["paypal", "cashapp", "venmo", "zelle", "other"];

const enc = new TextEncoder();
const b64url = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
const ub64url = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
function eq(a, b) {
  const x = typeof a === "string" ? enc.encode(a) : a;
  const y = typeof b === "string" ? enc.encode(b) : b;
  if (x.length !== y.length) return false;
  let r = 0;
  for (let i = 0; i < x.length; i++) r |= x[i] ^ y[i];
  return r === 0;
}

export function staffPreviewOn(env) {
  return String(env && env.STAFF_PREVIEW) === "1";
}

export function staffEnabled(env) {
  return staffPreviewOn(env) || String(env && env.CHAT_STAFF) === "1";
}

export function staffSecret(env) {
  if (env && env.STAFF_SECRET) return String(env.STAFF_SECRET);
  // Preview-only fallback. Production must set STAFF_SECRET and must not use ADMIN_KEY here.
  if (staffPreviewOn(env) && env && (env.ADMIN_KEY || env.SHOW_TICK_KEY)) return String(env.ADMIN_KEY || env.SHOW_TICK_KEY);
  return "";
}

export function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", ...extra },
  });
}

export function forbidden(msg = "Forbidden") {
  return json({ ok: false, error: msg }, 403);
}

export async function sha256hex(s) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(String(s)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(env, msg) {
  const secret = staffSecret(env);
  if (!secret) throw new Error("missing staff secret");
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}

export async function ensureStaff(env) {
  if (!env || !env.SHOWDB) return;
  for (const sql of [
    "CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)",
    "CREATE TABLE IF NOT EXISTS meg_payout_method (id INTEGER PRIMARY KEY CHECK (id=1), method TEXT NOT NULL, handle TEXT NOT NULL, updated_ms INTEGER)",
    "CREATE TABLE IF NOT EXISTS meg_payouts (id TEXT PRIMARY KEY, amount_cents INTEGER NOT NULL, paid_ms INTEGER NOT NULL, method TEXT, handle TEXT, note TEXT, by_who TEXT)",
    "CREATE TABLE IF NOT EXISTS meg_tip_payouts (id TEXT PRIMARY KEY, amount_cents INTEGER NOT NULL, fee_cents INTEGER NOT NULL DEFAULT 0, paid_ms INTEGER NOT NULL, method TEXT, handle TEXT, note TEXT, by_who TEXT)",
    "CREATE TABLE IF NOT EXISTS staff_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, actor TEXT, role TEXT, action TEXT, detail TEXT)",
    "ALTER TABLE orders ADD COLUMN ref TEXT",
  ]) {
    try { await env.SHOWDB.prepare(sql).run(); } catch (e) {}
  }
}

export async function getSetting(env, k, fallback = "") {
  const row = await env.SHOWDB.prepare("SELECT v FROM settings WHERE k=?").bind(k).first();
  return row && row.v != null ? String(row.v) : fallback;
}

export async function setSetting(env, k, v) {
  await env.SHOWDB.prepare("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(v)).run();
}

export const DEFAULT_PROFILE = {
  display_name: DEFAULT_COHOST_NAME,
  badge_text: "CO-HOST",
  badge_emoji: "⭐",
  badge_color: "#7b3ff2",
  title_on_air: "Co-Host and Chat Director, Meg Sable",
  sponsor_ref: MEG_REF,
  submission_perk: "unlimited_free",
  share_num: MEG_SHARE_NUM,
  share_den: MEG_SHARE_DEN,
  enabled: true,
  tonight_on: true,
  theme: "studio",
  spot_wording: "This part of the show is brought to you by Meg Sable.",
  spot_song: "",
  quick_ids: ["submit", "sponsor", "cut", "radio", "time", "vote", "welcome", "rules"],
  mute_lengths: [5, 10, 30],
  perk_emails: MEG_EMAILS.slice(),
  perk_artists: ["meg sable"],
};

export const COHOST_SETTING_KEYS = [
  "display_name", "badge_emoji", "badge_color", "spot_wording", "spot_song",
  "quick_ids", "mute_lengths", "tonight_on", "theme",
];
export const ADMIN_SETTING_KEYS = COHOST_SETTING_KEYS.concat([
  "badge_text", "title_on_air", "sponsor_ref", "submission_perk",
  "share_num", "share_den", "enabled", "perk_emails", "perk_artists",
]);

function clampName(s, fallback, max) {
  const n = String(s || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  if (!n) return fallback;
  return n.slice(0, max);
}

export function cleanProfile(input, keys) {
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  const allow = new Set(keys || ADMIN_SETTING_KEYS);
  if (allow.has("display_name")) {
    const n = clampName(src.display_name, "", 40);
    if (n && /^[\p{L}\p{N} _.'!-]{2,40}$/u.test(n)) out.display_name = n.length > 20 ? n.slice(0, 20) : n;
  }
  if (allow.has("badge_text")) {
    const b = clampName(src.badge_text, "", 16);
    if (b) out.badge_text = b.toUpperCase();
  }
  if (allow.has("badge_emoji")) {
    const e = String(src.badge_emoji || "").trim().slice(0, 8);
    if (e && !/[<>]/.test(e)) out.badge_emoji = e;
  }
  if (allow.has("badge_color")) {
    const c = String(src.badge_color || "").trim();
    if (/^#([0-9a-fA-F]{6})$/.test(c)) out.badge_color = c.toLowerCase();
  }
  if (allow.has("title_on_air")) {
    const ti = clampName(src.title_on_air, "", 80);
    if (ti) out.title_on_air = ti;
  }
  if (allow.has("sponsor_ref")) {
    const r = String(src.sponsor_ref || "").trim().toLowerCase();
    if (/^[a-z0-9_-]{1,20}$/.test(r)) out.sponsor_ref = r;
  }
  if (allow.has("submission_perk")) {
    const p = String(src.submission_perk || "").trim();
    if (p === "unlimited_free" || p === "standard") out.submission_perk = p;
  }
  if (allow.has("share_num") || allow.has("share_den")) {
    const num = Math.floor(+src.share_num);
    const den = Math.floor(+src.share_den);
    if (Number.isFinite(num) && Number.isFinite(den) && num >= 1 && den >= num && den <= 20) {
      out.share_num = num;
      out.share_den = den;
    }
  }
  if (allow.has("enabled") && src.enabled != null) out.enabled = !!src.enabled;
  if (allow.has("tonight_on") && src.tonight_on != null) out.tonight_on = !!src.tonight_on;
  if (allow.has("theme")) {
    const th = String(src.theme || "").trim();
    if (["studio", "gold", "midnight"].includes(th)) out.theme = th;
  }
  if (allow.has("spot_wording")) {
    const w = String(src.spot_wording || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    if (w.length <= 240) out.spot_wording = w;
  }
  if (allow.has("spot_song")) {
    const s = String(src.spot_song || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    if (s.length <= 80) out.spot_song = s;
  }
  if (allow.has("quick_ids") && Array.isArray(src.quick_ids)) {
    const known = new Set(QUICK_POSTS.map((q) => q.id));
    const ids = [];
    for (const id of src.quick_ids) {
      const i = String(id || "");
      if (known.has(i) && !ids.includes(i)) ids.push(i);
    }
    if (ids.length) out.quick_ids = ids;
  }
  if (allow.has("mute_lengths") && Array.isArray(src.mute_lengths)) {
    const allowed = new Set([5, 10, 15, 30, 60]);
    const mins = [];
    for (const n of src.mute_lengths) {
      const v = Math.floor(+n);
      if (allowed.has(v) && !mins.includes(v)) mins.push(v);
    }
    mins.sort((a, b) => a - b);
    if (mins.length) out.mute_lengths = mins;
  }
  if (allow.has("perk_emails") && Array.isArray(src.perk_emails)) {
    const emails = [];
    for (const e of src.perk_emails) {
      const em = String(e || "").trim().toLowerCase();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) && !emails.includes(em) && emails.length < 8) emails.push(em);
    }
    out.perk_emails = emails;
  }
  if (allow.has("perk_artists") && Array.isArray(src.perk_artists)) {
    const names = [];
    for (const a of src.perk_artists) {
      const n = String(a || "").trim().toLowerCase().replace(/\s+/g, " ");
      if (n.length >= 2 && n.length <= 40 && !names.includes(n) && names.length < 8) names.push(n);
    }
    out.perk_artists = names;
  }
  return out;
}

export async function getProfile(env) {
  let raw = "";
  try { raw = await getSetting(env, "staff_cohost_profile", ""); } catch (e) {}
  let saved = {};
  if (raw) { try { saved = JSON.parse(raw) || {}; } catch (e) { saved = {}; } }
  const name = await cohostName(env);
  const p = { ...DEFAULT_PROFILE, ...saved, display_name: name || saved.display_name || DEFAULT_PROFILE.display_name };
  if (!Array.isArray(p.quick_ids) || !p.quick_ids.length) p.quick_ids = DEFAULT_PROFILE.quick_ids.slice();
  if (!Array.isArray(p.mute_lengths) || !p.mute_lengths.length) p.mute_lengths = [5, 10, 30];
  if (!Array.isArray(p.perk_emails)) p.perk_emails = DEFAULT_PROFILE.perk_emails.slice();
  if (!Array.isArray(p.perk_artists)) p.perk_artists = DEFAULT_PROFILE.perk_artists.slice();
  p.share_num = Math.max(1, Math.floor(+p.share_num) || MEG_SHARE_NUM);
  p.share_den = Math.max(p.share_num, Math.floor(+p.share_den) || MEG_SHARE_DEN);
  p.enabled = p.enabled !== false;
  p.tonight_on = p.tonight_on !== false;
  return p;
}

export function publicProfile(p, { forCohost } = {}) {
  const q = p || DEFAULT_PROFILE;
  const out = {
    display_name: q.display_name,
    badge_text: q.badge_text,
    badge_emoji: q.badge_emoji,
    badge_color: q.badge_color,
    title_on_air: q.title_on_air,
    sponsor_ref: q.sponsor_ref,
    submission_perk: q.submission_perk,
    share_num: q.share_num,
    share_den: q.share_den,
    enabled: q.enabled,
    tonight_on: q.tonight_on,
    theme: q.theme,
    spot_wording: q.spot_wording,
    spot_song: q.spot_song,
    quick_ids: q.quick_ids,
    mute_lengths: q.mute_lengths,
  };
  if (!forCohost) {
    out.perk_emails = q.perk_emails;
    out.perk_artists = q.perk_artists;
  }
  return out;
}

export async function saveProfile(env, patch, keys) {
  const cur = await getProfile(env);
  const cleaned = cleanProfile(patch, keys);
  const next = { ...cur, ...cleaned };
  if (cleaned.display_name) await setSetting(env, "staff_cohost_name", cleaned.display_name);
  const store = { ...next };
  await setSetting(env, "staff_cohost_profile", JSON.stringify(store));
  return next;
}

export function perkMatch(profile, email, artist) {
  const p = profile || DEFAULT_PROFILE;
  if (p.submission_perk !== "unlimited_free") return false;
  const em = String(email || "").trim().toLowerCase();
  if (em && (p.perk_emails || []).includes(em)) return true;
  const name = String(artist || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (name && (p.perk_artists || []).includes(name)) return true;
  return false;
}

export function pickedQuickPosts(profile) {
  const ids = (profile && profile.quick_ids) || DEFAULT_PROFILE.quick_ids;
  const map = new Map(QUICK_POSTS.map((q) => [q.id, q]));
  return ids.map((id) => map.get(id)).filter(Boolean);
}

export async function refSalesCount(env, ref) {
  const r = String(ref || MEG_REF).toLowerCase();
  try {
    const row = await env.SHOWDB.prepare(
      "SELECT COUNT(*) n FROM orders WHERE status='paid' AND lower(coalesce(ref,''))=? AND (sq_order_id IS NULL OR sq_order_id NOT LIKE 'TEST-%')"
    ).bind(r).first();
    return (row && +row.n) || 0;
  } catch (e) {
    return 0;
  }
}

export function adminPayoutView(sum, history) {
  return {
    ok: true,
    share_cents: sum.share_cents,
    paid_cents: sum.paid_cents,
    owed_cents: sum.owed_cents,
    can_pay: !!(sum && sum.has_method),
    history: (history || []).map((r) => ({ id: r.id, amount_cents: r.amount_cents, paid_ms: r.paid_ms })),
  };
}


export async function audit(env, actor, role, action, detail) {
  try {
    await env.SHOWDB.prepare("INSERT INTO staff_audit(ts,actor,role,action,detail) VALUES(?,?,?,?,?)")
      .bind(Date.now(), String(actor || ""), String(role || ""), String(action || ""), String(detail || "").slice(0, 500)).run();
  } catch (e) {}
}

export async function cohostName(env) {
  const n = (await getSetting(env, "staff_cohost_name", DEFAULT_COHOST_NAME)).replace(/\s+/g, " ").trim();
  return n || DEFAULT_COHOST_NAME;
}

export function badgeFor(role, profile) {
  if (role === "host") return HOST_BADGE;
  if (role === "cohost" || role === "view_meg") {
    const p = profile || {};
    const emo = String(p.badge_emoji || "⭐").trim() || "⭐";
    const text = String(p.badge_text || "CO-HOST").trim() || "CO-HOST";
    return emo + " " + text;
  }
  return "";
}

export function displayNameFor(role, storedCohost) {
  if (role === "host") return HOST_NAME;
  if (role === "cohost" || role === "view_meg") return storedCohost || DEFAULT_COHOST_NAME;
  return "";
}

export function cookieHeader(value, maxAgeSec) {
  const parts = [
    `${STAFF_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, maxAgeSec | 0)}`,
  ];
  return parts.join("; ");
}

export function viewCookieHeader(value, maxAgeSec = VIEW_MAX_AGE) {
  const parts = [
    `${VIEW_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, maxAgeSec | 0)}`,
  ];
  return parts.join("; ");
}

export function isViewContext(request) {
  try {
    const url = new URL(request.url);
    const path = url.pathname || "";
    if (path === "/cohost" || path.startsWith("/cohost/")) return true;
    if (String(request.headers.get("x-staff-view") || "") === "1") return true;
    if (url.searchParams.get("view") === "1") return true;
  } catch (e) {}
  return false;
}

export function rawNamedCookie(request, name) {
  const m = (request.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + name.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&") + "=([^;]+)"));
  return m ? m[1] : "";
}

export function mainCookieIsViewMeg(request) {
  const raw = rawNamedCookie(request, STAFF_COOKIE);
  return !!(raw && raw.startsWith("view_meg."));
}

export function clearStaleViewMainCookie(request) {
  return mainCookieIsViewMeg(request) ? cookieHeader("", 0) : null;
}

export async function parseSessionToken(env, raw) {
  if (!raw) return null;
  const parts = String(raw).split(".");
  if (parts.length !== 4) return null;
  const [role, exp, sid, sig] = parts;
  if (!["host", "cohost", "view_meg"].includes(role)) return null;
  if (+exp < Date.now()) return null;
  const expect = await hmac(env, `${role}.${exp}.${sid}`);
  if (!eq(sig, expect)) return null;
  return { role, exp: +exp, sid, token: String(raw), isView: role === "view_meg", actor: role === "view_meg" ? "danny" : (role === "host" ? "danny" : "meg") };
}

export async function makeStaffSession(env, role, hours = 12) {
  const exp = Date.now() + hours * 3600e3;
  const sid = crypto.randomUUID();
  const p = `${role}.${exp}.${sid}`;
  return p + "." + (await hmac(env, p));
}

export async function readStaffSession(env, request) {
  if (!staffEnabled(env) || !staffSecret(env)) return null;
  const allowView = isViewContext(request);
  const mainRaw = rawNamedCookie(request, STAFF_COOKIE);
  const viewRaw = rawNamedCookie(request, VIEW_COOKIE);
  const u = new URL(request.url);
  const altRaw = u.searchParams.get("s") || request.headers.get("x-staff-session") || "";

  if (allowView) {
    for (const raw of [viewRaw, altRaw]) {
      const s = await parseSessionToken(env, raw);
      if (s && s.role === "view_meg") return s;
    }
  }

  // Show page, public chat, and other non-view requests: never treat view_meg as the signed-in staff identity.
  for (const raw of [mainRaw, altRaw]) {
    const s = await parseSessionToken(env, raw);
    if (s && s.role !== "view_meg") return s;
  }
  return null;
}

export async function staffPublic(env, session) {
  if (!session) return { ok: true, role: null };
  const profile = await getProfile(env);
  const name = displayNameFor(session.role, profile.display_name);
  const quick = session.role === "host" ? QUICK_POSTS : pickedQuickPosts(profile);
  return {
    ok: true,
    role: session.role,
    name,
    badge: badgeFor(session.role, profile),
    badge_color: profile.badge_color,
    is_view: session.role === "view_meg",
    actor: session.actor,
    can_links: true,
    can_quick: session.role === "host" || session.role === "cohost" || session.role === "view_meg",
    can_delete_any: session.role === "host",
    can_delete_nonhost: session.role === "host" || session.role === "cohost" || session.role === "view_meg",
    can_mute: session.role === "host" || session.role === "cohost" || session.role === "view_meg",
    can_mute_host: session.role === "host",
    can_clear: session.role === "host",
    can_rules: session.role === "host",
    can_payout_method: session.role === "cohost",
    can_mark_paid: false,
    can_admin: false,
    tonight_on: profile.tonight_on,
    enabled: profile.enabled,
    theme: profile.theme,
    mute_lengths: profile.mute_lengths,
    quick_posts: quick,
    profile: publicProfile(profile, { forCohost: true }),
  };
}

async function storedHash(env, key, envFallback) {
  const fromDb = (await getSetting(env, key, "")).trim().toLowerCase();
  if (fromDb) return fromDb;
  const fromEnv = String(env[envFallback] || "").trim().toLowerCase();
  return fromEnv;
}

export async function loginWithToken(env, token) {
  const t = String(token || "").trim();
  if (t.length < 24 || t.length > 200) return null;
  const hash = await sha256hex(t);
  const host = await storedHash(env, "staff_host_token_hash", "CHAT_HOST_TOKEN_HASH");
  const co = await storedHash(env, "staff_cohost_token_hash", "CHAT_COHOST_TOKEN_HASH");
  const view = await storedHash(env, "staff_view_meg_token_hash", "CHAT_VIEW_MEG_TOKEN_HASH");
  if (host && eq(hash, host)) return "host";
  if (co && eq(hash, co)) return "cohost";
  if (view && eq(hash, view)) return "view_meg";
  return null;
}

export async function saveTokenHash(env, key, token) {
  const hash = await sha256hex(token);
  await setSetting(env, key, hash);
  return hash;
}

export function looksLikeSecretPayout(handle) {
  const s = String(handle || "");
  const digits = s.replace(/\D/g, "");
  if (/\b\d{9}\b/.test(s) && /\b\d{8,17}\b/.test(s) && !s.includes("@")) return true; // routing + account-ish
  if (digits.length >= 13 && digits.length <= 19 && !s.includes("@") && !/^\+?\d{10,15}$/.test(s.replace(/[\s()-]/g, ""))) return true; // card-ish
  if (/routing|account number|iban|swift|password|ssn|social security/i.test(s)) return true;
  return false;
}

export function cleanHandle(method, handle) {
  let h = String(handle || "").replace(/\s+/g, " ").trim();
  if (h.length < 2 || h.length > 120) return null;
  if (looksLikeSecretPayout(h)) return null;
  if (method === "cashapp") h = h.replace(/^\$/, "");
  if (method === "venmo") h = h.replace(/^@/, "");
  if (!h) return null;
  return h;
}

export async function paidEarningsCents(env) {
  const row = await env.SHOWDB.prepare(
    "SELECT COALESCE(SUM(cents),0) cents FROM orders WHERE status='paid' AND kind!='tip' AND (sq_order_id IS NULL OR sq_order_id NOT LIKE 'TEST-%')"
  ).first();
  return (row && +row.cents) || 0;
}

export function megShareCents(totalCents, profile) {
  const num = (profile && +profile.share_num) || MEG_SHARE_NUM;
  const den = (profile && +profile.share_den) || MEG_SHARE_DEN;
  return Math.floor(Math.max(0, +totalCents || 0) * num / den);
}

export async function payoutsPaidCents(env) {
  const row = await env.SHOWDB.prepare("SELECT COALESCE(SUM(amount_cents),0) cents FROM meg_payouts").first();
  return (row && +row.cents) || 0;
}

export async function payoutHistory(env, { includeHandle } = {}) {
  const rows = (await env.SHOWDB.prepare("SELECT id,amount_cents,paid_ms,method,handle,note,by_who FROM meg_payouts ORDER BY paid_ms DESC LIMIT 50").all()).results || [];
  return rows.map((r) => {
    const o = { id: r.id, amount_cents: r.amount_cents, paid_ms: r.paid_ms, method: r.method || "" };
    if (includeHandle) {
      o.handle = r.handle || "";
      o.note = r.note || "";
      o.by_who = r.by_who || "";
    }
    return o;
  });
}

export async function megMethod(env) {
  return (await env.SHOWDB.prepare("SELECT method,handle,updated_ms FROM meg_payout_method WHERE id=1").first()) || null;
}

export function payMegLink(method, handle, cents) {
  const amt = (Math.max(0, +cents || 0) / 100).toFixed(2);
  const h = String(handle || "").trim();
  if (!method || !h) return { url: null, copy: "", label: "No payout method saved yet" };
  if (method === "paypal") {
    const m = h.match(/paypal\.me\/([^/?#]+)/i);
    const name = m ? m[1] : (h.includes("@") ? null : h.replace(/^@/, ""));
    if (name) return { url: `https://www.paypal.com/paypalme/${encodeURIComponent(name)}/${amt}`, copy: "", label: "Pay with PayPal" };
    return { url: null, copy: h, label: "PayPal — copy this email" };
  }
  if (method === "cashapp") {
    const tag = h.replace(/^\$/, "");
    return { url: `https://cash.app/$${encodeURIComponent(tag)}/${amt}`, copy: "", label: "Pay with Cash App" };
  }
  if (method === "venmo") {
    const u = h.replace(/^@/, "");
    return { url: `https://venmo.com/${encodeURIComponent(u)}?txn=pay&amount=${encodeURIComponent(amt)}&note=${encodeURIComponent("LIVE ON AIR Radio Music Review")}`, copy: "", label: "Pay with Venmo" };
  }
  if (method === "zelle") return { url: null, copy: h, label: "Zelle — copy this handle" };
  return { url: null, copy: h, label: "Other — see Meg's note" };
}

export async function megShareSummary(env, { includeMethod } = {}) {
  const profile = await getProfile(env);
  const total = await paidEarningsCents(env);
  const share = megShareCents(total, profile);
  const paid = await payoutsPaidCents(env);
  const owed = Math.max(0, share - paid);
  const method = includeMethod ? await megMethod(env) : null;
  const pay = includeMethod && method ? payMegLink(method.method, method.handle, owed) : null;
  return {
    ok: true,
    share_cents: share,
    paid_cents: paid,
    owed_cents: owed,
    has_method: !!(method && method.method && method.handle),
    // Internal only when includeMethod is true. Callers must not send this object to Danny's browser.
    ...(includeMethod ? { site_total_cents: total, method: method ? { method: method.method, handle: method.handle, updated_ms: method.updated_ms } : null, pay } : {}),
  };
}

export async function isAdminSession(env, request, validSession) {
  return !!(await validSession(env, request));
}

// Reads host, cohost, or view_meg from any cookie or token, even outside view context.
// Used only to block co-host / view-as tokens from admin routes.
export async function peekStaffIncludingView(env, request) {
  if (!staffEnabled(env) || !staffSecret(env)) return null;
  const u = new URL(request.url);
  const raws = [
    rawNamedCookie(request, STAFF_COOKIE),
    rawNamedCookie(request, VIEW_COOKIE),
    u.searchParams.get("s") || "",
    request.headers.get("x-staff-session") || "",
  ];
  for (const raw of raws) {
    const s = await parseSessionToken(env, raw);
    if (s) return s;
  }
  return null;
}

export async function denyCohostAdmin(env, request, session) {
  const s = session || (await peekStaffIncludingView(env, request));
  if (s && (s.role === "cohost" || s.role === "view_meg")) return forbidden("Forbidden");
  return null;
}

export const QUICK_POSTS = [
  { id: "submit", label: "Submit", text: "🎤 Submit your songs FREE for LIVE on-air radio play! Up to 10 songs a day: https://liveonairradiomusicreview.com/submit/" },
  { id: "sponsor", label: "Sponsor", text: "📣 Want your business or music on the air? Become a sponsor of LIVE ON AIR Radio Music Review and get \"brought to you by\" shout-outs on the show: https://liveonairradiomusicreview.com/sponsor/" },
  { id: "cut", label: "Skip the wait", text: "⏩ Want your song played sooner? Cut the Line or Super Cut gets you played next: https://liveonairradiomusicreview.com/submit/?tier=cut" },
  { id: "radio", label: "Radio 24/7", text: "📻 The show plays 24/7 on the radio between live shows. Listen: https://liveonairradiomusicreview.com/radio" },
  { id: "time", label: "Show time", text: "⏰ LIVE every day at 4 PM Central. Bring your friends!" },
  { id: "vote", label: "Vote", text: "🗳️ Vote for your favorite songs during the show, your votes count!" },
  { id: "welcome", label: "Welcome", text: "👋 Welcome in! Grab a seat, drop your name and where you're listening from." },
  { id: "rules", label: "Rules", text: "🛡️ Chat rules: cussing is OK, but no slurs, hate, threats or spam. Keep it fun!" },
];

export const PROMO_POSTS = [
  {
    id: 1,
    title: "Short invite",
    with_link: "Come hang out on LIVE radio tonight! LIVE ON AIR Radio Music Review is on every day at 4 PM Central. Submit a song free (up to 10 a day) and vote live: https://liveonairradiomusicreview.com",
    plain: "Come hang out on LIVE radio tonight! LIVE ON AIR Radio Music Review is on every day at 4 PM Central. Submit a song free (up to 10 a day) and vote live at liveonairradiomusicreview.com",
  },
  {
    id: 2,
    title: "For artists",
    with_link: "Artists: get your song on LIVE radio. LIVE ON AIR Radio Music Review plays every day at 4 PM Central. Free submissions, up to 10 songs a day, and the crowd votes live. https://liveonairradiomusicreview.com",
    plain: "Artists: get your song on LIVE radio. LIVE ON AIR Radio Music Review plays every day at 4 PM Central. Free submissions, up to 10 songs a day, and the crowd votes live. liveonairradiomusicreview.com",
  },
  {
    id: 3,
    title: "Daily reminder",
    with_link: "It's a daily LIVE radio show — every day at 4 PM Central. Tune in to LIVE ON AIR Radio Music Review, vote for your favorites, and send in a song free (up to 10 a day): https://liveonairradiomusicreview.com",
    plain: "It's a daily LIVE radio show — every day at 4 PM Central. Tune in to LIVE ON AIR Radio Music Review, vote for your favorites, and send in a song free (up to 10 a day) at liveonairradiomusicreview.com",
  },
  {
    id: 4,
    title: "Voting",
    with_link: "The crowd votes live on every song. Join us on LIVE radio, every day at 4 PM Central, at LIVE ON AIR Radio Music Review. https://liveonairradiomusicreview.com",
    plain: "The crowd votes live on every song. Join us on LIVE radio, every day at 4 PM Central, at LIVE ON AIR Radio Music Review. liveonairradiomusicreview.com",
  },
  {
    id: 5,
    title: "Friends",
    with_link: "Bring a friend and come listen. LIVE ON AIR Radio Music Review is LIVE radio every day at 4 PM Central. New music, live voting, and free song submissions (up to 10 a day). https://liveonairradiomusicreview.com",
    plain: "Bring a friend and come listen. LIVE ON AIR Radio Music Review is LIVE radio every day at 4 PM Central. New music, live voting, and free song submissions (up to 10 a day). liveonairradiomusicreview.com",
  },
  {
    id: 6,
    title: "Submit today",
    with_link: "Got a song? Submit it free for LIVE on-air radio play — up to 10 songs a day — on LIVE ON AIR Radio Music Review. We're live every day at 4 PM Central. https://liveonairradiomusicreview.com",
    plain: "Got a song? Submit it free for LIVE on-air radio play — up to 10 songs a day — on LIVE ON AIR Radio Music Review. We're live every day at 4 PM Central. liveonairradiomusicreview.com",
  },
  {
    id: 7,
    title: "Where to listen",
    with_link: "Looking for something to listen to? LIVE ON AIR Radio Music Review is on LIVE every day at 4 PM Central. Hear new songs and vote as they play: https://liveonairradiomusicreview.com",
    plain: "Looking for something to listen to? LIVE ON AIR Radio Music Review is on LIVE every day at 4 PM Central. Hear new songs and vote as they play at liveonairradiomusicreview.com",
  },
  {
    id: 8,
    title: "Independent music",
    with_link: "Independent artists, this one's for you. Get played on LIVE radio at LIVE ON AIR Radio Music Review, every day at 4 PM Central. Free to submit, up to 10 songs a day, and listeners vote live. https://liveonairradiomusicreview.com",
    plain: "Independent artists, this one's for you. Get played on LIVE radio at LIVE ON AIR Radio Music Review, every day at 4 PM Central. Free to submit, up to 10 songs a day, and listeners vote live. liveonairradiomusicreview.com",
  },
  {
    id: 9,
    title: "Tonight",
    with_link: "We're on tonight at 4 PM Central — and every day. LIVE ON AIR Radio Music Review is LIVE radio, with live voting and free song submissions (up to 10 a day). https://liveonairradiomusicreview.com",
    plain: "We're on tonight at 4 PM Central — and every day. LIVE ON AIR Radio Music Review is LIVE radio, with live voting and free song submissions (up to 10 a day). liveonairradiomusicreview.com",
  },
  {
    id: 10,
    title: "Share the show",
    with_link: "Share this with someone who loves new music. LIVE ON AIR Radio Music Review goes LIVE every day at 4 PM Central. Listen, vote, or submit a song free (up to 10 a day): https://liveonairradiomusicreview.com",
    plain: "Share this with someone who loves new music. LIVE ON AIR Radio Music Review goes LIVE every day at 4 PM Central. Listen, vote, or submit a song free (up to 10 a day) at liveonairradiomusicreview.com",
  },
];

export const SAFETY_TIPS = [
  "Post the show on each site no more than once or twice a day.",
  "Vary the wording and never paste the same text over and over.",
  "Space posts and comments out (several minutes apart, never rapid-fire).",
  "Don't drop links in other people's comments or groups that don't allow promo.",
  "Use the plain text address (liveonairradiomusicreview.com) on music sites, where links can get flagged.",
  "If a site ever warns you, stop posting there for a few days.",
];
