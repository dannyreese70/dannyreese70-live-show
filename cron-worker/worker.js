// Every minute: tick the show, wake a sleeping Caster.fm server, email
// host@example.com if the radio has been off for more than 10 minutes,
// and send unpaid-sponsorship payment reminders (every 2 days for 30 days).
// Free Cloudflare cron + existing D1. Box broadcaster is left in place.
const RADIO_API = "https://liveonairradiomusicreview.com/api/show/radio";
const TICK_URL = "https://dannyreese70.com/api/show/tick";
const SPONSOR_REMIND_URL = "https://liveonairradiomusicreview.com/api/show/sponsor-remind";
const LISTEN = "https://liveonairradiomusicreview.ismyradio.com";
const DANNY = "host@example.com";
const FROM_EMAIL = "songs@dannyreese70.com";
const hostEmail = (env) => (env && env.DANNY_EMAIL) || DANNY;
const DOWN_MS = 10 * 60 * 1000;
const CASTER_INFO = "https://hub.cloud.caster.fm/private/accountInfo";
const CASTER_START = "https://hub.cloud.caster.fm/private/server/start";
const CASTER_COOLDOWN_MS = 90 * 1000;

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(tickShow(env));
    ctx.waitUntil(wakeCaster(env));
    ctx.waitUntil(watchRadio(env));
    ctx.waitUntil(subscribeArtists(env));
    ctx.waitUntil(remindUnpaidSponsors(env));
  },
};

async function tickShow(env) {
  try {
    await fetch(TICK_URL, {
      method: "POST",
      headers: { "x-tick-key": env.SHOW_TICK_KEY, "user-agent": "dr70-show-cron/1" },
    }).then((r) => r.text());
  } catch (e) {}
}

async function remindUnpaidSponsors(env) {
  try {
    await fetch(SPONSOR_REMIND_URL, {
      method: "POST",
      headers: { "x-tick-key": env.SHOW_TICK_KEY, "user-agent": "dr70-show-cron/1" },
    }).then((r) => r.text());
  } catch (e) {}
}

async function getSetting(env, k, d) {
  if (!env.SHOWDB) return d;
  try {
    const r = await env.SHOWDB.prepare("SELECT v FROM settings WHERE k=?").bind(k).first();
    return r ? r.v : d;
  } catch (e) {
    return d;
  }
}

async function setSetting(env, k, v) {
  if (!env.SHOWDB) return;
  await env.SHOWDB.prepare("INSERT INTO settings(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(v)).run();
}

async function radioIsLive() {
  try {
    const r = await fetch(RADIO_API, { headers: { "user-agent": "dr70-radio-watch/1" }, cf: { cacheTtl: 0 } });
    if (r.ok) {
      const j = await r.json();
      if (j && j.live === true) return true;
      if (j && j.live === false) return false;
    }
  } catch (e) {}
  return null;
}

async function casterReq(token, method, url) {
  const r = await fetch(url, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/json",
      "User-Agent": "dr70-show-cron/1",
    },
  });
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch (e) {}
  // Never log or persist the body: accountInfo includes the Icecast source password.
  return { status: r.status, json: j };
}

function casterReady(info) {
  const ready = info && info.json && info.json.streaming_server_ready;
  return ready === 1 || ready === "1" || ready === true;
}

async function wakeCaster(env) {
  const token = env.CASTER_PRIVATE_TOKEN;
  if (!token) {
    await setSetting(env, "caster_wake_last", "no token");
    return;
  }
  // If the box is already sending audio, the Caster server is up. Skip the API.
  const live = await radioIsLive();
  if (live === true) {
    await setSetting(env, "caster_wake_last", "skipped, radio live");
    return;
  }
  const now = Date.now();
  const last = parseInt(await getSetting(env, "caster_wake_at", "0"), 10) || 0;
  if (last && now - last < CASTER_COOLDOWN_MS) return;
  try {
    const info = await casterReq(token, "GET", CASTER_INFO);
    if (info.status === 401) {
      await setSetting(env, "caster_wake_last", "token rejected");
      return;
    }
    if (info.status === 429) {
      await setSetting(env, "caster_wake_at", String(now));
      await setSetting(env, "caster_wake_last", "rate limited");
      return;
    }
    if (casterReady(info)) {
      await setSetting(env, "caster_wake_last", "already running");
      return;
    }
    await setSetting(env, "caster_wake_at", String(now));
    const start = await casterReq(token, "POST", CASTER_START);
    let err = start.json && start.json.error;
    if (err && typeof err === "object") err = err.message;
    let lastv = "start " + start.status;
    if (start.json && start.json.success) lastv = "started";
    else if (start.status === 406) lastv = "already running";
    else if (start.status === 429) lastv = "rate limited";
    else if (err) lastv = "error: " + String(err).slice(0, 80);
    await setSetting(env, "caster_wake_last", lastv);
  } catch (e) {
    await setSetting(env, "caster_wake_last", "request failed");
  }
}

async function sendAlert(env, subject, text) {
  if (env.BREVO_API_KEY) {
    try {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", "api-key": env.BREVO_API_KEY },
        body: JSON.stringify({
          sender: { name: "LIVE ON AIR Radio", email: FROM_EMAIL },
          to: [{ email: hostEmail(env) }],
          subject,
          textContent: text,
        }),
      });
      if (r.ok) return "brevo";
    } catch (e) {}
  }
  try {
    const r = await fetch("https://formsubmit.co/ajax/" + hostEmail(env), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        name: "LIVE ON AIR radio watch",
        _subject: subject,
        message: text,
        _captcha: "false",
      }),
    });
    if (r.ok) return "formsubmit";
  } catch (e) {}
  return null;
}

async function watchRadio(env) {
  const now = Date.now();
  const live = await radioIsLive();
  if (live === true) {
    const alerted = await getSetting(env, "radio_watch_alerted", "0");
    await setSetting(env, "radio_watch_down_since", "0");
    if (alerted === "1") {
      await setSetting(env, "radio_watch_alerted", "0");
      await sendAlert(
        env,
        "LIVE ON AIR radio is back on",
        "The LIVE ON AIR RADIO MUSIC REVIEW stream is playing again.\n\nListen: " + LISTEN + "\n",
      );
    }
    return;
  }
  if (live !== false) {
    // API unreachable — do not alert from an unknown state.
    return;
  }
  let since = parseInt(await getSetting(env, "radio_watch_down_since", "0"), 10) || 0;
  if (!since) {
    await setSetting(env, "radio_watch_down_since", String(now));
    return;
  }
  const alerted = await getSetting(env, "radio_watch_alerted", "0");
  if (now - since >= DOWN_MS && alerted !== "1") {
    const mins = Math.round((now - since) / 60000);
    const sent = await sendAlert(
      env,
      "LIVE ON AIR radio has been off for more than 10 minutes",
      "The LIVE ON AIR RADIO MUSIC REVIEW stream has been off for about " + mins + " minutes.\n\n"
        + "Listen page: " + LISTEN + "\n"
        + "This is an automatic check. The show website tries to wake the Caster.fm server by itself. "
        + "If the radio stays off, the music source may still be down.\n",
    );
    if (sent) await setSetting(env, "radio_watch_alerted", "1");
  }
}

// Nightly: subscribe DANNYREESE70 to artists who left a YouTube link.
// No-ops if OAuth secrets are missing. Never logs tokens or secrets.
const YT_API = "https://www.googleapis.com/youtube/v3";
const YT_TOKEN = "https://oauth2.googleapis.com/token";
const YT_MAX_NIGHT = 100;
const YT_OWN_HANDLES = new Set(["dannyreese70"]);

async function ensureYtTable(env) {
  if (!env.SHOWDB) return;
  try {
    await env.SHOWDB.prepare(
      "CREATE TABLE IF NOT EXISTS yt_subscriptions (channel_id TEXT PRIMARY KEY, artist TEXT, show_id TEXT, sub_id TEXT, youtube_url TEXT, subscribed_ms INTEGER, status TEXT NOT NULL, error TEXT)"
    ).run();
  } catch (e) {}
}

function ctParts(ms) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const g = (t) => parts.find((p) => p.type === t).value;
  return { year: g("year"), month: g("month"), day: g("day"), hour: +g("hour"), minute: +g("minute") };
}

function inCt615Window(ms) {
  const p = ctParts(ms);
  return p.hour === 6 && p.minute >= 15 && p.minute <= 19;
}

function parseYoutubeRef(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    const host = u.hostname.replace(/^www\./i, "").toLowerCase();
    if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(host)) return null;
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? { kind: "video", id } : null;
    }
    const parts = u.pathname.split("/").filter(Boolean);
    const v = u.searchParams.get("v");
    if (v) return { kind: "video", id: v };
    if (parts[0] === "shorts" && parts[1]) return { kind: "video", id: parts[1] };
    if (parts[0] === "embed" && parts[1]) return { kind: "video", id: parts[1] };
    if (parts[0] === "live" && parts[1]) return { kind: "video", id: parts[1] };
    if (parts[0] === "channel" && parts[1] && /^UC[\w-]{20,}$/.test(parts[1])) return { kind: "channel", id: parts[1] };
    if (parts[0] && parts[0].startsWith("@")) {
      const h = parts[0].replace(/^@/, "").split("/")[0];
      return h ? { kind: "handle", id: h } : null;
    }
    if (parts[0] === "user" && parts[1]) return { kind: "user", id: parts[1] };
    // /c/customName would need search.list — skipped on purpose.
    return null;
  } catch (e) {
    return null;
  }
}

async function ytGet(access, path, params) {
  const u = new URL(YT_API + path);
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: "Bearer " + access, Accept: "application/json" } });
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch (e) {}
  return { status: r.status, json: j };
}

async function refreshAccess(env) {
  const body = new URLSearchParams({
    client_id: env.YOUTUBE_CLIENT_ID,
    client_secret: env.YOUTUBE_CLIENT_SECRET,
    refresh_token: env.YOUTUBE_REFRESH_TOKEN,
    grant_type: "refresh_token",
  });
  const r = await fetch(YT_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.access_token) return { error: "token_refresh_failed", status: r.status };
  return { access: j.access_token };
}

async function resolveChannel(access, ref) {
  if (!ref) return null;
  if (ref.kind === "channel") return ref.id;
  if (ref.kind === "handle") {
    const r = await ytGet(access, "/channels", { part: "id", forHandle: ref.id });
    const id = r.json && r.json.items && r.json.items[0] && r.json.items[0].id;
    return id || null;
  }
  if (ref.kind === "user") {
    const r = await ytGet(access, "/channels", { part: "id", forUsername: ref.id });
    const id = r.json && r.json.items && r.json.items[0] && r.json.items[0].id;
    return id || null;
  }
  if (ref.kind === "video") {
    const r = await ytGet(access, "/videos", { part: "snippet", id: ref.id });
    const id = r.json && r.json.items && r.json.items[0] && r.json.items[0].snippet && r.json.items[0].snippet.channelId;
    return id || null;
  }
  return null;
}

async function ownChannelId(env, access) {
  const cached = await getSetting(env, "yt_own_channel_id", "");
  if (cached && cached.startsWith("UC")) return cached;
  const r = await ytGet(access, "/channels", { part: "id", mine: "true" });
  const id = r.json && r.json.items && r.json.items[0] && r.json.items[0].id;
  if (id) await setSetting(env, "yt_own_channel_id", id);
  return id || "";
}

async function recordYt(env, row) {
  await env.SHOWDB.prepare(
    "INSERT INTO yt_subscriptions(channel_id,artist,show_id,sub_id,youtube_url,subscribed_ms,status,error) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(channel_id) DO UPDATE SET artist=excluded.artist, show_id=excluded.show_id, sub_id=excluded.sub_id, youtube_url=excluded.youtube_url, subscribed_ms=excluded.subscribed_ms, status=excluded.status, error=excluded.error"
  ).bind(row.channel_id, row.artist || "", row.show_id || "", row.sub_id || "", row.youtube_url || "", row.subscribed_ms, row.status, row.error || null).run();
}

async function subscribeOne(access, channelId) {
  const r = await fetch(YT_API + "/subscriptions?part=snippet", {
    method: "POST",
    headers: { Authorization: "Bearer " + access, "content-type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ snippet: { resourceId: { kind: "youtube#channel", channelId } } }),
  });
  const j = await r.json().catch(() => null);
  if (r.ok) return { status: "subscribed" };
  const reason = j && j.error && (j.error.errors && j.error.errors[0] && j.error.errors[0].reason || j.error.message || "");
  const msg = String(reason || ("http " + r.status)).slice(0, 160);
  if (r.status === 400 || r.status === 409) {
    const already = /subscriptionDuplicate|alreadyExists|duplicate/i.test(msg);
    if (already) return { status: "already" };
  }
  if (r.status === 403 && /quotaExceeded|dailyLimitExceeded/i.test(msg)) return { status: "quota", error: msg };
  return { status: "error", error: msg, http: r.status };
}

async function processShowSubs(env, show) {
  await ensureYtTable(env);
  try {
    await env.SHOWDB.prepare("ALTER TABLE submissions ADD COLUMN youtube_url TEXT").run();
  } catch (e) {}

  const tok = await refreshAccess(env);
  if (tok.error) {
    const last = await getSetting(env, "yt_subs_error_show", "");
    if (last !== show.id) {
      await setSetting(env, "yt_subs_error_show", show.id);
      await setSetting(env, "yt_subs_last", "token refresh failed");
      await sendAlert(
        env,
        "YouTube auto-subscribe needs attention",
        "The nightly show job could not refresh the YouTube login for show " + show.id + ".\nThe refresh token may have expired or the Google client secrets need to be updated.\nNo channels were subscribed this run.\n"
      );
    }
    return;
  }
  const access = tok.access;
  const own = await ownChannelId(env, access);
  const rows = (await env.SHOWDB.prepare(
    "SELECT id, artist, youtube_url, link_url FROM submissions WHERE show_id=? AND status IN ('played','locked','queued')"
  ).bind(show.id).all()).results || [];

  const seenChan = new Set();
  const work = [];
  for (const row of rows) {
    const url = (row.youtube_url && String(row.youtube_url).trim()) || (row.link_url && String(row.link_url).trim()) || "";
    const ref = parseYoutubeRef(url);
    if (!ref) continue;
    if (ref.kind === "handle" && YT_OWN_HANDLES.has(ref.id.toLowerCase())) continue;
    work.push({ row, url, ref });
  }

  let did = 0;
  let errors = 0;
  for (const item of work) {
    if (did >= YT_MAX_NIGHT) break;
    let channelId = null;
    try { channelId = await resolveChannel(access, item.ref); } catch (e) { channelId = null; }
    if (!channelId) continue;
    if (own && channelId === own) continue;
    if (seenChan.has(channelId)) continue;
    seenChan.add(channelId);
    const prior = await env.SHOWDB.prepare("SELECT channel_id, status FROM yt_subscriptions WHERE channel_id=?").bind(channelId).first();
    if (prior && (prior.status === "subscribed" || prior.status === "already")) continue;

    const res = await subscribeOne(access, channelId);
    const now = Date.now();
    if (res.status === "quota") {
      await recordYt(env, { channel_id: channelId, artist: item.row.artist, show_id: show.id, sub_id: item.row.id, youtube_url: item.url, subscribed_ms: now, status: "error", error: "quota" });
      await setSetting(env, "yt_subs_last", "quota exceeded on " + show.id);
      const qflag = await getSetting(env, "yt_subs_error_show", "");
      if (qflag !== show.id) {
        await setSetting(env, "yt_subs_error_show", show.id);
        await sendAlert(env, "YouTube auto-subscribe hit the daily quota", "The nightly subscribe job stopped early for show " + show.id + " because the free YouTube API daily quota was used up. It will try remaining artists on a later run.\n");
      }
      break;
    }
    await recordYt(env, {
      channel_id: channelId,
      artist: item.row.artist,
      show_id: show.id,
      sub_id: item.row.id,
      youtube_url: item.url,
      subscribed_ms: now,
      status: res.status,
      error: res.error || null,
    });
    if (res.status === "subscribed" || res.status === "already") did++;
    else errors++;
  }

  await setSetting(env, "yt_subs_for_show", show.id);
  await setSetting(env, "yt_subs_last", "show " + show.id + " processed, " + did + " subscribed or already, " + errors + " errors");
}

async function subscribeArtists(env) {
  if (!env.SHOWDB) return;
  if (!env.YOUTUBE_CLIENT_ID || !env.YOUTUBE_CLIENT_SECRET || !env.YOUTUBE_REFRESH_TOKEN) return;

  const now = Date.now();
  const lastFail = parseInt(await getSetting(env, "yt_subs_fail_ms", "0"), 10) || 0;
  const inFallback = inCt615Window(now);

  try {
    const show = await env.SHOWDB.prepare(
      "SELECT id, start_ms, dur_ms, status FROM shows WHERE status='done' ORDER BY start_ms DESC LIMIT 1"
    ).first();
    if (!show) return;
    const already = await getSetting(env, "yt_subs_for_show", "");
    if (already === show.id) return;
    const ended = show.start_ms + (show.dur_ms || 0) <= now;
    if (!ended) return;
    // Primary: run once the show is done. Fallback: also accept a retry at 6:15–6:19 AM CT.
    // If a previous attempt failed, wait 30 minutes unless we are in the fallback window.
    if (lastFail && now - lastFail < 30 * 60 * 1000 && !inFallback) return;
    await processShowSubs(env, show);
    await setSetting(env, "yt_subs_fail_ms", "0");
  } catch (e) {
    await setSetting(env, "yt_subs_fail_ms", String(now));
    await setSetting(env, "yt_subs_last", "run failed");
  }
}
