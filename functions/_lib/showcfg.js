// Nightly music review show: shared config + helpers.
export const FROM_EMAIL = "songs@dannyreese70.com";
export const SHOW_NAME = "DANNYREESE70 LIVE: The Music Review Show";
export const TAGLINE = "Your Song. Live On Air. The People Vote.";
export const BRAND = "LIVE ON AIR RADIO MUSIC REVIEW";
export const FROM_NAME = "Live On Air Radio Music Review";
export const DANNY = "host@example.com"; // override with env.DANNY_EMAIL in workers
export const SITE = "https://liveonairradiomusicreview.com"; // the show lives on its own domain
export const showBase = (env) => (env && env.SHOW_ORIGIN) || SITE;

export const TIERS = {
  free: { name: "Free (standard queue)", cents: 0, rank: 2 },
  cut: { name: "Cut the Line", cents: 1000, rank: 1 },
  super: { name: "Super Cut the Line", cents: 4000, rank: 0 },
};
export const COACH = {
  check: { name: "Quick Song Check", cents: 2500, needsSong: true },
  full: { name: "Full Review", cents: 5000, needsSong: true },
  plan: { name: "Get Heard Plan", cents: 7500, needsSong: false },
  bundle: { name: "Bundle: Super Cut the Line + Full Review + Get Heard Plan", cents: 9900, needsSong: true },
};
// segment lengths (ms) of the broadcast timeline
// pad = silent cushion after each song so a song is never cut short by a rounding error
export const SEG = { intro: 18000, announce: 10000, pad: 2500, result: 14000, final: 18000 };
export const MAX_AUDIO = 24 * 1024 * 1024;
export const MAX_PHOTO = 1.5 * 1024 * 1024;
export const MAX_VIDEO = 24 * 1024 * 1024;
export const MAX_SONG_S = 420;
export const FREE_SONGS_PER_DAY = 10;
export const DEFAULT_SUBMIT_IP_PER_DAY = 40;
export const UNLIMITED_FREE = Number.POSITIVE_INFINITY;
// Per-artist daily free-song caps. Email match wins; artist name is a case-insensitive fallback.
// Infinity means no daily cap (Meg Sable, co-host).
export const DAILY_FREE_LIMIT_EMAILS = {
  // Per-email caps belong in a secret/config, not in the public repo.
};
export const DAILY_FREE_LIMIT_ARTISTS = {
  "meg sable": UNLIMITED_FREE,
};
export function dailyFreeLimit(email, artist) {
  const em = String(email || "").trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DAILY_FREE_LIMIT_EMAILS, em)) return DAILY_FREE_LIMIT_EMAILS[em];
  const name = String(artist || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (Object.prototype.hasOwnProperty.call(DAILY_FREE_LIMIT_ARTISTS, name)) return DAILY_FREE_LIMIT_ARTISTS[name];
  return FREE_SONGS_PER_DAY;
}
export function submitIpLimit(email, artist) {
  const em = String(email || "").trim().toLowerCase();
  // Raise the per-connection cap only when an email is present, so a blank form cannot farm extra tries.
  // An allowlisted email always wins; otherwise the artist-name fallback applies when an email is provided.
  if (!em) return DEFAULT_SUBMIT_IP_PER_DAY;
  const cap = dailyFreeLimit(email, artist);
  if (!Number.isFinite(cap)) return 200;
  return Math.max(DEFAULT_SUBMIT_IP_PER_DAY, cap);
}
export const AUDIO_EXT = ["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "aiff", "aif", "aifc", "wma"];
export const VIDEO_EXT = ["mp4", "mov", "webm", "m4v", "avi", "mkv", "wmv"];
export const fileExt = (name) => { const m = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/); return m ? m[1] : ""; };
const AUDIO_MIME = /^(audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|aacp|wav|x-wav|wave|x-pn-wav|vnd\.wave|flac|x-flac|ogg|opus|aiff|x-aiff|aifc|x-aifc|wma|x-ms-wma)|application\/ogg)$/i;
const VIDEO_MIME = /^(video\/(mp4|quicktime|webm|x-m4v|m4v|avi|x-msvideo|msvideo|x-matroska|mkv|x-ms-wmv|x-ms-asf|wmv)|application\/x-matroska)$/i;
export function sniffAudio(u) {
  if (!u || u.length < 4) return null;
  if (u[0] === 0x49 && u[1] === 0x44 && u[2] === 0x33) return "audio/mpeg";
  if (u[0] === 0xff && (u[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (u.length >= 12 && u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x41 && u[10] === 0x56 && u[11] === 0x45) return "audio/wav";
  if (u[0] === 0x66 && u[1] === 0x4c && u[2] === 0x61 && u[3] === 0x43) return "audio/flac";
  if (u[0] === 0x4f && u[1] === 0x67 && u[2] === 0x67 && u[3] === 0x53) return "audio/ogg";
  if (u.length >= 12 && u[0] === 0x46 && u[1] === 0x4f && u[2] === 0x52 && u[3] === 0x4d && u[8] === 0x41 && u[9] === 0x49 && u[10] === 0x46) return "audio/aiff";
  if (u[0] === 0xff && (u[1] & 0xf6) === 0xf0) return "audio/aac";
  if (u.length >= 16 && u[0] === 0x30 && u[1] === 0x26 && u[2] === 0xb2 && u[3] === 0x75) return "audio/x-ms-wma";
  if (u.length >= 8 && u[4] === 0x66 && u[5] === 0x74 && u[6] === 0x79 && u[7] === 0x70) return "audio/mp4";
  return null;
}
export function sniffVideo(u) {
  if (!u || u.length < 4) return null;
  if (u.length >= 8 && u[4] === 0x66 && u[5] === 0x74 && u[6] === 0x79 && u[7] === 0x70) return "video/mp4";
  if (u.length >= 8 && u[4] === 0x6d && u[5] === 0x6f && u[6] === 0x6f && u[7] === 0x76) return "video/quicktime";
  if (u[0] === 0x1a && u[1] === 0x45 && u[2] === 0xdf && u[3] === 0xa3) return "video/webm";
  if (u.length >= 12 && u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x41 && u[9] === 0x56 && u[10] === 0x49) return "video/x-msvideo";
  if (u.length >= 16 && u[0] === 0x30 && u[1] === 0x26 && u[2] === 0xb2 && u[3] === 0x75) return "video/x-ms-wmv";
  return null;
}
export function allowAudio(name, mime) {
  const ext = fileExt(name), m = String(mime || "").split(";")[0].trim();
  if (AUDIO_EXT.includes(ext)) return true;
  if (m && m !== "application/octet-stream" && AUDIO_MIME.test(m)) return true;
  return false;
}
export function allowVideo(name, mime) {
  const ext = fileExt(name), m = String(mime || "").split(";")[0].trim();
  if (VIDEO_EXT.includes(ext)) return true;
  if (m && m !== "application/octet-stream" && VIDEO_MIME.test(m)) return true;
  return false;
}
export function audioAlreadyPlayable(ext, type) {
  const e = (ext || "").toLowerCase(), t = String(type || "").toLowerCase();
  if (e === "mp3" || t === "audio/mpeg" || t === "audio/mp3") return true;
  if (e === "wav" || /wav|wave/.test(t)) return true;
  if (e === "m4a" || e === "aac" || /audio\/(mp4|aac|x-m4a|m4a|aacp)/.test(t)) return true;
  return false;
}

export const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json;charset=utf-8", "cache-control": "no-store", ...h } });
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const rid = (n = 10) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((x) => "abcdefghjkmnpqrstuvwxyz23456789"[x % 31]).join(""); };
export async function sha(s) { const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); return [...d].map((x) => x.toString(16).padStart(2, "0")).join(""); }
export function hashInt(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

export async function getSetting(env, k, d = null) { const r = await env.SHOWDB.prepare("SELECT v FROM settings WHERE k=?").bind(k).first(); return r ? r.v : d; }
export async function setSetting(env, k, v) { await env.SHOWDB.prepare("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(v)).run(); }
export async function cfg(env) {
  const rows = (await env.SHOWDB.prepare("SELECT k,v FROM settings").all()).results || [];
  const m = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  return {
    enabled: (m.enabled ?? "1") === "1",
    show_time: /^\d{1,2}:\d{2}$/.test(m.show_time || "") ? m.show_time : "16:00",
    end_time: /^\d{1,2}:\d{2}$/.test(m.end_time || "") ? m.end_time : "0:00",
    test_len_min: Math.max(3, Math.min(120, parseInt(m.test_len_min || "15", 10) || 15)),
    lock_min: Math.max(2, Math.min(240, parseInt(m.lock_min || "30", 10) || 30)),
    override_ms: parseInt(m.override_ms || "0", 10) || 0,
    last_tick_ms: parseInt(m.last_tick_ms || "0", 10) || 0,
    show_name: (m.show_name || SHOW_NAME).slice(0, 80),
    tagline: (m.tagline || TAGLINE).slice(0, 120),
    extra_cents: Math.max(100, Math.min(5000, parseInt(m.extra_cents || "500", 10) || 500)),
    sq_location: m.sq_location || "",
  };
}

// ---- America/Chicago time helpers ----
const fmtCT = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
export function ctParts(ms) {
  const o = {}; for (const p of fmtCT.formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute };
}
export function ctToEpoch(y, m, d, h, mi) {
  const base = Date.UTC(y, m - 1, d, h, mi);
  for (const off of [6, 5, 7]) { const c = base + off * 3600e3; const p = ctParts(c); if (p.y === y && p.m === m && p.d === d && p.h === h && p.mi === mi) return c; }
  return base + 6 * 3600e3;
}
export const dateKey = (p) => `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
export function startFor(showTime, y, m, d) { const [h, mi] = showTime.split(":").map(Number); return ctToEpoch(y, m, d, Math.min(23, h), Math.min(59, mi)); }
export function addDays(p, n) { const t = new Date(Date.UTC(p.y, p.m - 1, p.d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
// End of the show day that starts at (y,m,d): end_time on the same date, or the next day if it is not after the start ("0:00" = midnight).
export function endFor(c, y, m, d) {
  const S = startFor(c.show_time, y, m, d); const [h, mi] = c.end_time.split(":").map(Number);
  let E = ctToEpoch(y, m, d, Math.min(23, h), Math.min(59, mi));
  if (E <= S + 600000) { const n = addDays({ y, m, d }, 1); E = ctToEpoch(n.y, n.m, n.d, Math.min(23, h), Math.min(59, mi)); }
  return E;
}
export const fmtTime = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: "America/Chicago", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " CT";
export const fmtClock = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"} CT`; };
export const money = (c) => "$" + (c / 100).toFixed(c % 100 ? 2 : 0);

export function cleanText(s, n = 80) { return String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n); }
export function cleanSpoken(s) { return cleanText(s, 60).replace(/[^\p{L}\p{N} '’.,&!?-]/gu, "").replace(/\s+/g, " ").trim(); }
export const emailOk = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) && e.length <= 254;

const BAD = /\b(nigg\w*|fagg?\w*|kike|spic|chink|retard\w*|kill (all|yourself)|nazi|heil hitler|white power)\b/i;
export const badText = (s) => BAD.test(String(s || ""));

// ---- host lines (casual radio style). Announce lines <= ~20 words so they fit the 10s window ----
const ANN = [
  (t, a) => `Alright, up next. Here's ${a} with ${t}. Let's give it a listen.`,
  (t, a) => `Coming at you now, ${a}, and the song is ${t}. Turn it up!`,
  (t, a) => `Okay y'all, this one's from ${a}. It's called ${t}. Here we go!`,
  (t, a) => `Next on the show, ${a} with ${t}. Hope you're ready for this one.`,
  (t, a) => `Here we go, folks. ${a}, with ${t}. Sit back and enjoy.`,
  (t, a) => `Well alright! ${a} is up, playing ${t}. Let's hear it.`,
];
export function announceText(sub, first) {
  const t0 = cleanSpoken(sub.title) || "this one", a0 = cleanSpoken(sub.artist) || "our next artist";
  if (first && sub.tier === "super") return `First up tonight, a Super Cut the Line pick. Here's ${a0} with ${t0}. Let's go!`.slice(0, 190);
  const base = ANN[hashInt(sub.id) % ANN.length](t0, a0);
  return (sub.explicit ? "Heads up, explicit lyrics on this one. " + base.replace(/^(Alright, up next\. |Okay y'all, |Well alright! |Here we go, folks\. )/, "") : base).slice(0, 200);
}
export const INTRO_VARIANTS = [
  "Well hey there, y'all, and welcome to Live On Air Radio Music Review, DANNYREESE70 Live! Vote on every song, right now, at liveonairradiomusicreview.com/vote. Let's hear some new music!",
  "Evenin', everybody! You're tuned in to Live On Air Radio Music Review, DANNYREESE70 Live. Vote on every song at liveonairradiomusicreview.com/vote. Here we go!",
  "Welcome in, folks! It's showtime on Live On Air Radio Music Review, with DANNYREESE70 Live. Your song, live on air, and the people vote. Cast your votes at liveonairradiomusicreview.com/vote!",
];
export const FINAL_VARIANTS = [
  "And that's the show, folks! Tonight's leaderboard and winner are up on your screen. Thanks for listening to Live On Air Radio Music Review, DANNYREESE70 Live, and we'll see you tomorrow night.",
  "That wraps it up for tonight! Check the leaderboard on your screen to see who took the crown. Thanks for voting, and we'll be back tomorrow on Live On Air Radio Music Review, DANNYREESE70 Live.",
];
export function resultBand(avg, n) {
  if (!n) return "none";
  return String(Math.min(10, Math.max(1, Math.round(avg * 2) / 2))).replace(".", "_");
}
export function resultText(avg, n) {
  if (!n) return "No votes came in on that one, but thanks for sharing it with us.";
  const v = Math.min(10, Math.max(1, Math.round(avg * 2) / 2));
  const words = Number.isInteger(v) ? String(v) : `${Math.floor(v)} and a half`;
  return `The crowd gave that one ${v >= 8 && v < 9 ? "an" : "a"} ${words} out of ten. Nice job!`;
}

export function parseMp3(buf) {
  const u = new Uint8Array(buf); let p = 0;
  if (u[0] === 0x49 && u[1] === 0x44 && u[2] === 0x33) p = 10 + ((u[6] & 127) << 21 | (u[7] & 127) << 14 | (u[8] & 127) << 7 | (u[9] & 127));
  const BR1 = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], BR2 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], BR3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  for (let i = p, lim = Math.min(u.length - 4, p + 200000); i < lim; i++) {
    if (u[i] !== 0xff || (u[i + 1] & 0xe0) !== 0xe0) continue;
    const ver = (u[i + 1] >> 3) & 3, layer = (u[i + 1] >> 1) & 3, bri = u[i + 2] >> 4, sri = (u[i + 2] >> 2) & 3;
    if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) continue;
    const kbps = ver === 3 ? BR3[bri] : (layer === 1 ? BR3 : BR2)[bri];
    const br = (ver === 3 ? BR3 : BR2)[bri]; const sr = SR[ver][sri]; const spf = ver === 3 ? 1152 : 576;
    const mono = ((u[i + 3] >> 6) & 3) === 3; const side = ver === 3 ? (mono ? 17 : 32) : (mono ? 9 : 17);
    for (const tag of ["Xing", "Info"]) {
      const o = i + 4 + side; if (String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]) === tag && (u[o + 7] & 1)) {
        const frames = (u[o + 8] << 24 | u[o + 9] << 16 | u[o + 10] << 8 | u[o + 11]) >>> 0;
        if (frames > 0) return { seconds: frames * spf / sr, kbps: br, sr };
      }
    }
    return { seconds: ((u.length - i) * 8) / (br * 1000), kbps: br, sr };
  }
  return null;
}
