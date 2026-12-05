import { validSession, adminKeyOk } from "../../_lib/auth.js";
import * as C from "../../_lib/showcfg.js";
import { sendMail, mailConfirm } from "../../_lib/showmail.js";
import { createLink, orderPaid } from "../../_lib/showsq.js";
import { cleanAnalysis } from "../../_lib/showcoach.js";
import { ensureShow, nextScheduled, computeResults, settleOrder, tick, rebuildLineup, finalizeShows, clipHash, slotInfo, slotText, sendReminders, cloudClips, fillerAnnounce, spreadByArtist, songIsBlocked, ensureHouseAutoVotes, HOUSE_AUTO_VOTER, votableItem, ensureVotesSchema, playVoteKey, firstPlayOff, clipKey } from "../../_lib/showcore.js";
import { handleSponsorCheckout, handleSponsorReview, pendingForIngest, markIngested, ensureSponsorTable, activeSponsorNames, sponsorStatusExtra, listAdminSponsors, listDeskSponsors, updateSponsorPlace, postPaidSponsorChat, handleSponsorLookup, handleSponsorUpdate, handleStaffSponsorMedia, serveSponsorMedia, endExpiredSponsors, expiredSponsorIds } from "../../_lib/sponsors.js";
import { sendUnpaidSponsorReminders } from "../../_lib/sponsorremind.js";
import { handleStaffApi, handleAdminMeg } from "../../_lib/staffapi.js";
import { handleTipCheckout } from "../../_lib/tips.js";
import { denyCohostAdmin, readStaffSession, staffEnabled } from "../../_lib/staff.js";

const { json, cfg, TIERS, COACH, rid, sha, cleanText, emailOk, badText, MAX_AUDIO, MAX_PHOTO, MAX_VIDEO, MAX_SONG_S, setSetting, getSetting, fmtClock, fileExt, sniffAudio, sniffVideo, allowAudio, allowVideo, audioAlreadyPlayable, dailyFreeLimit, submitIpLimit } = C;

const sniffImg = (u) => (u[0] === 0xff && u[1] === 0xd8 ? "image/jpeg" : u[0] === 0x89 && u[1] === 0x50 ? "image/png" : u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57 ? "image/webp" : null);
const looksMp3 = (u) => (u[0] === 0x49 && u[1] === 0x44 && u[2] === 0x33) || (u[0] === 0xff && (u[1] & 0xe0) === 0xe0);
let colsReady = false;
async function ensureCols(env) {
  if (colsReady) return;
  for (const sql of [
    "ALTER TABLE submissions ADD COLUMN video_bytes INTEGER DEFAULT 0",
    "ALTER TABLE submissions ADD COLUMN video_ready INTEGER DEFAULT 0",
    "ALTER TABLE submissions ADD COLUMN audio_ready INTEGER DEFAULT 1",
    "ALTER TABLE submissions ADD COLUMN youtube_url TEXT",
  ]) { try { await env.SHOWDB.prepare(sql).run(); } catch (e) {} }
  colsReady = true;
}
const showBase = C.showBase;
// The show site's proxy Worker forwards the real visitor IP, trusted only when it presents the shared key.
const clientIp = (req, env) => (env.SHOW_TICK_KEY && req.headers.get("x-show-proxy") === env.SHOW_TICK_KEY && req.headers.get("x-show-client-ip")) || req.headers.get("cf-connecting-ip") || "x";
const ipHash = async (req, env) => (await sha("ip|" + clientIp(req, env))).slice(0, 16);
const isTick = (env, req) => { const k = req.headers.get("x-tick-key") || new URL(req.url).searchParams.get("k") || ""; return !!(env.SHOW_TICK_KEY && k && k === env.SHOW_TICK_KEY); };
async function isAdmin(env, req) { return (await validSession(env, req)) || adminKeyOk(env, req, null) || isTick(env, req); }
async function rateHit(env, key, max, windowMs) {
  const now = Date.now(); const r = await env.SHOWDB.prepare("SELECT n,ts FROM rate WHERE k=?").bind(key).first();
  if (!r || now - r.ts > windowMs) { await env.SHOWDB.prepare("INSERT INTO rate(k,n,ts) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=1, ts=excluded.ts").bind(key, now).run(); return true; }
  if (r.n >= max) return false;
  await env.SHOWDB.prepare("UPDATE rate SET n=n+1 WHERE k=?").bind(key).run(); return true;
}
function directLink(u) {
  try {
    const x = new URL(u); if (!/^https?:$/.test(x.protocol)) return null;
    if (/(^|\.)dropbox\.com$/.test(x.hostname)) { x.searchParams.delete("dl"); x.searchParams.set("dl", "1"); return x.toString(); }
    if (x.hostname === "drive.google.com") { const m = x.pathname.match(/\/file\/d\/([^/]+)/) || null; const id = m ? m[1] : x.searchParams.get("id"); if (id) return `https://drive.google.com/uc?export=download&id=${id}`; }
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(x.hostname) || x.hostname.endsWith(".local") || x.hostname.endsWith(".internal")) return null;
    return x.toString();
  } catch (e) { return null; }
}
function cleanYoutubeUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  if (s.length > 300) return null;
  try {
    const x = new URL(s);
    if (!/^https?:$/.test(x.protocol)) return null;
    const host = x.hostname.replace(/^www\./i, "").toLowerCase();
    if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(host)) return null;
    x.hash = "";
    return x.toString();
  } catch (e) { return null; }
}
const needShow = (kind, product) => kind === "show" || kind === "extra" || product === "bundle";

async function handleOrder(env, request, ctx) {
  let f; try { f = await request.formData(); } catch (e) { return json({ ok: false, error: "Please try again." }, 400); }
  if (f.get("website")) return json({ ok: true, id: "x", token: "x" });
  const c = await cfg(env);
  if (!c.enabled) return json({ ok: false, error: "Submissions are paused right now." }, 503);
  const kind = String(f.get("kind") || "show"), product = String(f.get("product") || "");
  const tier = kind === "show" ? String(f.get("tier") || "free") : "free";
  if (!["show", "extra", "coach"].includes(kind)) return json({ ok: false, error: "Bad request." }, 400);
  if (kind === "show" && !TIERS[tier]) return json({ ok: false, error: "Pick a spot." }, 400);
  if (kind === "coach" && !COACH[product]) return json({ ok: false, error: "Pick a coaching option." }, 400);
  const artist = cleanText(f.get("artist"), 60), title = cleanText(f.get("title"), 80), email = String(f.get("email") || "").trim().toLowerCase();
  const genre = cleanText(f.get("genre"), 80);
  const youtubeUrl = cleanYoutubeUrl(f.get("youtube_url"));
  if (youtubeUrl === null) return json({ ok: false, error: "That YouTube link does not look right. Paste a channel or video link, or leave it blank." }, 400);
  const ipH = await ipHash(request, env);
  if (!(await rateHit(env, "ord:" + ipH, submitIpLimit(email, artist), 86400e3))) return json({ ok: false, error: "Too many tries today. Please come back tomorrow." }, 429);
  if (!artist) return json({ ok: false, error: "Enter your artist name." }, 400);
  if (!emailOk(email)) return json({ ok: false, error: "Enter a valid email." }, 400);
  if ([artist, title, genre, f.get("goals"), f.get("feedback"), f.get("extra_note")].some((x) => badText(x))) return json({ ok: false, error: "Please keep it friendly: hate speech and threats are not allowed." }, 400);
  const show = needShow(kind, product);
  if (show && String(f.get("rights") || "") !== "1") return json({ ok: false, error: "Please check the box confirming you own the rights and allow the song to be played and reviewed on the show." }, 400);
  if (String(f.get("terms") || "") !== "1") return json({ ok: false, error: "Please agree to the Terms." }, 400);
  const song = COACH[product] ? COACH[product].needsSong : true;
  const wantSong = kind !== "coach" || song;

  // Free main songs per email (or artist-name fallback) per show night; default 10, overridable in DAILY_FREE_LIMIT_EMAILS. Cut and Super Cut are unlimited. One paid Extra Song still allowed.
  let extraCents = 0;
  if (show) {
    const since = Date.now() - 14 * 3600e3; // "per night" = this show day (queued, on air, or already played in the last 14 hours)
    const mains = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM submissions s LEFT JOIN shows sh ON sh.id=s.show_id WHERE s.email=? AND s.kind='main' AND (s.status IN ('queued','locked') OR (s.status='played' AND sh.start_ms>?))").bind(email, since).first()).n;
    if (kind === "extra") {
      if (!mains) return json({ ok: false, error: "An Extra Song goes with your main song. Submit your main song first (free or paid), using the same email, then add the extra." }, 400);
      const ex = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM submissions s LEFT JOIN shows sh ON sh.id=s.show_id WHERE s.email=? AND s.kind='extra' AND (s.status IN ('queued','locked') OR (s.status='played' AND sh.start_ms>?))").bind(email, since).first()).n;
      if (ex) return json({ ok: false, error: "You've already booked your Extra Song tonight." }, 400);
      extraCents = c.extra_cents;
    } else if (tier === "free") {
      let freeLimit = dailyFreeLimit(email, artist);
      if (staffEnabled(env) && Number.isFinite(freeLimit)) {
        try {
          const { getProfile, perkMatch } = await import("../../_lib/staff.js");
          const prof = await getProfile(env);
          if (perkMatch(prof, email, artist)) freeLimit = Infinity;
        } catch (e) {}
      }
      const frees = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM submissions s LEFT JOIN shows sh ON sh.id=s.show_id WHERE s.email=? AND s.kind='main' AND s.tier='free' AND (s.status IN ('queued','locked') OR (s.status='played' AND sh.start_ms>?))").bind(email, since).first()).n;
      if (Number.isFinite(freeLimit) && frees >= freeLimit) return json({ ok: false, error: `You've used your ${freeLimit} free spots today. Cut the Line or come back tomorrow!`, free_limit: true }, 400);
    }
  }

  if (show && title && await songIsBlocked(env, title, artist, email)) return json({ ok: false, error: "This song can't be added to the show." }, 400);

  await ensureCols(env);
  const maxAudioMb = MAX_AUDIO / 1048576, maxVideoMb = MAX_VIDEO / 1048576;
  // audio (MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF, WMA). A song file is required; video is optional.
  let audio = null, audioName = "", audioMime = "", audioType = null, link = String(f.get("link") || "").trim(), file = f.get("audio");
  if (wantSong) {
    if (file && typeof file === "object" && file.size > 0) {
      if (file.size > MAX_AUDIO) return json({ ok: false, error: `That song file is too big. The limit is ${maxAudioMb} MB.` }, 400);
      if (!allowAudio(file.name, file.type)) return json({ ok: false, error: "Please upload a song as MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA." }, 400);
      audio = await file.arrayBuffer(); audioName = file.name || ""; audioMime = file.type || "";
    } else if (link) {
      const u = directLink(link);
      if (!u) return json({ ok: false, error: "That link does not look right." }, 400);
      try {
        const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "user-agent": "DANNYREESE70-show/1.0" } });
        if (!r.ok) throw new Error("status " + r.status);
        const len = parseInt(r.headers.get("content-length") || "0", 10);
        if (len > MAX_AUDIO) return json({ ok: false, error: `That file is over the ${maxAudioMb} MB limit.` }, 400);
        audio = await r.arrayBuffer();
        if (audio.byteLength > MAX_AUDIO) return json({ ok: false, error: `That file is over the ${maxAudioMb} MB limit.` }, 400);
        audioName = u; audioMime = r.headers.get("content-type") || "";
        if (!allowAudio(audioName, audioMime)) return json({ ok: false, error: "That link does not look like a supported song file (MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA)." }, 400);
      } catch (e) { return json({ ok: false, error: "We could not download the song from that link. Use a direct file link (Dropbox or Google Drive share links work), or upload the file." }, 400); }
    } else if (kind !== "coach" || song) return json({ ok: false, error: "Upload your song, or paste a direct link to the song file." }, 400);
    if (audio) {
      const u8 = new Uint8Array(audio.slice(0, 24));
      audioType = sniffAudio(u8) || (allowAudio(audioName, audioMime) ? (audioMime || "application/octet-stream") : null);
      if (!audioType && !allowAudio(audioName, audioMime)) return json({ ok: false, error: "Please upload a song as MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA." }, 400);
    }
  }
  let dur = 0, audioReady = 0;
  if (audio) {
    const info = looksMp3(new Uint8Array(audio.slice(0, 16))) ? C.parseMp3(audio) : null;
    const cd = parseFloat(f.get("duration") || "0");
    dur = Math.max(info ? info.seconds : 0, cd > 0 && cd < 900 ? cd : 0);
    const playable = audioAlreadyPlayable(fileExt(audioName), audioType);
    if (dur && dur < 10) return json({ ok: false, error: "Songs need to be at least 10 seconds long." }, 400);
    if (dur > MAX_SONG_S) return json({ ok: false, error: `Songs can be up to ${Math.floor(MAX_SONG_S / 60)} minutes long.` }, 400);
    if (!dur && playable) return json({ ok: false, error: "We could not read the length of that song. Please try another export, or a WAV or MP3." }, 400);
    audioReady = playable && dur ? 1 : 0;
  }
  // photo
  let photo = null; const pf = f.get("photo");
  if (pf && typeof pf === "object" && pf.size > 0) {
    if (pf.size > MAX_PHOTO) return json({ ok: false, error: "That photo is too big (limit 1.5 MB). Pick a smaller one." }, 400);
    photo = await pf.arrayBuffer(); if (!sniffImg(new Uint8Array(photo.slice(0, 16)))) return json({ ok: false, error: "The photo must be a JPG, PNG or WebP image." }, 400);
  } else if (show) return json({ ok: false, error: "Please add an artist photo. It shows on screen while your song plays." }, 400);

  // optional music video
  let video = null, videoType = null;
  const vf = f.get("video");
  if (show && vf && typeof vf === "object" && vf.size > 0) {
    if (vf.size > MAX_VIDEO) return json({ ok: false, error: `That music video is too big. The limit is ${maxVideoMb} MB.` }, 400);
    if (!allowVideo(vf.name, vf.type)) return json({ ok: false, error: "Please upload a music video as MP4, MOV, WEBM, M4V, AVI, MKV or WMV." }, 400);
    video = await vf.arrayBuffer();
    videoType = sniffVideo(new Uint8Array(video.slice(0, 24))) || vf.type || "application/octet-stream";
  }

  const id = rid(10), token = rid(16), now = Date.now();
  let analysis = null; try { analysis = JSON.parse(String(f.get("analysis") || "null")); } catch (e) {}
  analysis = cleanAnalysis(analysis, dur || null);
  const hasSub = !!audio;
  const status = !hasSub ? null : kind === "extra" ? "pending" : show ? "queued" : "coach";
  if (kind === "extra") {
    const old = (await env.SHOWDB.prepare("SELECT id FROM submissions WHERE email=? AND kind='extra' AND status='pending'").bind(email).all()).results || [];
    for (const o of old) { await env.SHOWDB.prepare("DELETE FROM submissions WHERE id=?").bind(o.id).run(); await env.SHOWAUDIO.delete("audio:" + o.id); await env.SHOWAUDIO.delete("photo:" + o.id); await env.SHOWAUDIO.delete("video:" + o.id); }
  }
  if (hasSub) {
    await env.SHOWAUDIO.put("audio:" + id, audio, { metadata: { type: audioType || "application/octet-stream" } });
    if (photo) await env.SHOWAUDIO.put("photo:" + id, photo, { metadata: { type: sniffImg(new Uint8Array(photo.slice(0, 16))) } });
    if (video) await env.SHOWAUDIO.put("video:" + id, video, { metadata: { type: videoType || "application/octet-stream" } });
    await env.SHOWDB.prepare("INSERT INTO submissions(id,created_ms,artist,email,title,genre,link_url,audio_bytes,duration_s,analysis,tier,status,token,rights_ms,ip_hash,photo_bytes,explicit,kind,video_bytes,video_ready,audio_ready,youtube_url) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id, now, artist, email, title || "Untitled", genre, link || null, audio.byteLength, dur, JSON.stringify(analysis), "free", status, token, show ? now : null, ipH, photo ? photo.byteLength : 0, String(f.get("explicit") || "") === "1" ? 1 : 0, kind === "extra" ? "extra" : "main", video ? video.byteLength : 0, 0, audioReady, youtubeUrl || null).run();
  }
  const sub = hasSub ? { id, token, artist, email, title: title || "Untitled", tier: "free" } : null;
  const origin = showBase(env);
  const thanks = (ord) => `${origin}/thanks/?o=${ord}` + (hasSub ? `&id=${id}&t=${token}` : "");

  const paidProduct = kind === "show" ? (tier !== "free" ? tier : null) : kind === "extra" ? "extra" : product;
  const confirm = async () => {
    if (!sub || kind === "extra" || !show) return;
    if (show) await ensureShow(env, Date.now(), c);
    const sl = show ? await slotInfo(env, id, c) : null;
    if (sl && sl.where === "show") await env.SHOWDB.prepare("UPDATE submissions SET reminded=1 WHERE id=?").bind(id).run();
    await mailConfirm(env, sub, fmtClock(c.show_time), slotText(sl));
    await env.SHOWDB.prepare("UPDATE submissions SET confirm_sent=1 WHERE id=?").bind(id).run();
    await cloudClips(env, Date.now());
  };
  if (show && kind !== "extra") await ensureShow(env, Date.now(), c);
  if (!paidProduct) {
    ctx.waitUntil(confirm());
    const sl0 = show ? await slotInfo(env, id, c) : null;
    return json({ ok: true, id, token, paid: false, slot_text: slotText(sl0) });
  }
  const cents = kind === "show" ? TIERS[tier].cents : kind === "extra" ? extraCents : COACH[product].cents;
  const label = kind === "show" ? `Music Review Show: ${TIERS[tier].name}` : kind === "extra" ? "Music Review Show: Extra Song" : `DANNYREESE70 ${COACH[product].name}`;
  const ord = "ORD" + rid(8);
  const answers = { artist, title, genre, goals: cleanText(f.get("goals"), 600), feedback: cleanText(f.get("feedback"), 600), extra: cleanText(f.get("extra_note"), 600), name: artist };
  await env.SHOWDB.prepare("INSERT INTO orders(id,kind,product,cents,email,name,sub_id,answers,status,created_ms) VALUES(?,?,?,?,?,?,?,?,'pending',?)").bind(ord, kind === "show" ? "tier" : kind, paidProduct, cents, email, artist, hasSub ? id : null, JSON.stringify(answers), now).run();
  try {
    const link2 = await createLink(env, { ref: ord, name: label, cents, email, redirect: thanks(ord) });
    await env.SHOWDB.prepare("UPDATE orders SET pay_url=?, sq_order_id=? WHERE id=?").bind(link2.url, link2.sq_order_id, ord).run();
    if (sub && kind !== "extra") ctx.waitUntil(confirm());
    return json({ ok: true, id, token, paid: true, pay_url: link2.url, order: ord });
  } catch (e) {
    await env.SHOWDB.prepare("DELETE FROM orders WHERE id=?").bind(ord).run();
    if (hasSub && kind !== "show") { await env.SHOWDB.prepare("DELETE FROM submissions WHERE id=?").bind(id).run(); await env.SHOWAUDIO.delete("audio:" + id); await env.SHOWAUDIO.delete("photo:" + id); await env.SHOWAUDIO.delete("video:" + id); }
    return json({ ok: false, error: "Payment is not available right now. Please try again in a few minutes.", detail: String(e).slice(0, 100) }, 502);
  }
}


// Real "today" stats in America/Chicago: songs that have actually started playing
// (lineup items, excluding host-filler pads and TTS/station-break segments, which
// are not lineup song items). Artists = distinct submitters (email) or artist names.
async function todayPlayStats(env, now = Date.now()) {
  const p = C.ctParts(now);
  const dayStart = C.ctToEpoch(p.y, p.m, p.d, 0, 0);
  const nx = C.addDays(p, 1);
  const dayEnd = C.ctToEpoch(nx.y, nx.m, nx.d, 0, 0);
  const rows = (await env.SHOWDB.prepare("SELECT id, start_ms, lineup FROM shows WHERE start_ms < ? AND start_ms + dur_ms > ?").bind(dayEnd, dayStart).all()).results || [];
  const played = [];
  for (const row of rows) {
    let items;
    try { items = JSON.parse(row.lineup).items || []; } catch (e) { continue; }
    for (const it of items) {
      if (it.filler) continue;
      const start = row.start_ms + (Number(it.s_off) || 0);
      if (start >= dayStart && start < dayEnd && start <= now) played.push(it);
    }
  }
  const ids = [...new Set(played.map((it) => it.sub_id).filter((id) => id && !String(id).startsWith("F-")))];
  const byId = {};
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80);
    const ph = chunk.map(() => "?").join(",");
    const subs = (await env.SHOWDB.prepare(`SELECT id, email, artist FROM submissions WHERE id IN (${ph})`).bind(...chunk).all()).results || [];
    for (const s of subs) byId[s.id] = s;
  }
  const keys = new Set();
  for (const it of played) {
    const s = byId[it.sub_id];
    const em = s && s.email ? String(s.email).trim().toLowerCase() : "";
    if (em) keys.add("e:" + em);
    else {
      const a = String((s && s.artist) || it.artist || "").replace(/\s+/g, " ").trim().toLowerCase();
      if (a) keys.add("a:" + a);
    }
  }
  return { date: C.dateKey(p), songs_played: played.length, artists: keys.size };
}

async function publicState(env, request, ctx) {
  const now = Date.now(); let c = await cfg(env);
  try { await ensureShow(env, now, c); } catch (e) {}
  if (now - c.last_tick_ms > 90000) ctx.waitUntil(tick(env, ctx).catch(() => {}));
  const clips = new Set(((await env.SHOWDB.prepare("SELECT k FROM settings WHERE k LIKE 'tts_%'").all()).results || []).map((r) => r.k.slice(4)));
  const prep = (row, extra = {}) => {
    const L = JSON.parse(row.lineup);
    return { id: row.id, start_ms: row.start_ms, dur_ms: row.dur_ms, intro_v: L.intro_v, intro_text: L.intro_text, final_v: L.final_v, final_off: L.final_off, final_text: C.FINAL_VARIANTS[L.final_v], ...extra,
      items: L.items.filter((i) => !i.filler || row.start_ms + i.r_off + 14000 > Date.now() - 300000).map((i) => ({ filler: !!i.filler, media_id: i.media_id || i.sub_id, sub_id: i.sub_id, artist: i.artist, title: i.title, tier: i.tier, explicit: i.explicit, extra: i.extra, photo: i.photo, video: !!i.video, a_off: i.a_off, s_off: i.s_off, dur_ms: i.dur_ms, r_off: i.r_off, announce: i.announce, clip: clips.has(clipKey(i)), clip_id: clipKey(i), spot: !!i.spot })) };
  };
  const cur = await env.SHOWDB.prepare("SELECT * FROM shows WHERE start_ms<=? AND start_ms+dur_ms>? ORDER BY start_ms DESC LIMIT 1").bind(now, now).first();
  const up = await env.SHOWDB.prepare("SELECT * FROM shows WHERE start_ms>? AND status='locked' ORDER BY start_ms LIMIT 1").bind(now).first();
  const last = await env.SHOWDB.prepare("SELECT * FROM shows WHERE start_ms+dur_ms<=? ORDER BY start_ms DESC LIMIT 1").bind(now).first();
  const out = { now, enabled: c.enabled, show_time: c.show_time, show_label: fmtClock(c.show_time), lock_min: c.lock_min, end_time: c.end_time, end_label: fmtClock(c.end_time), show_name: c.show_name, tagline: c.tagline, extra_price: c.extra_cents, next_start_ms: nextScheduled(c, now), phase: "none" };
  const voter = new URL(request.url).searchParams.get("v") || "";
  if (cur) {
    const L = JSON.parse(cur.lineup);
    try { await ensureVotesSchema(env); } catch (e) {}
    try { await ensureHouseAutoVotes(env, cur, L, now); } catch (e) {}
    const res = await computeResults(env, cur, L, now);
    out.phase = "live"; out.show = prep(cur, { tally: res.tally });
    if (/^[a-z0-9-]{8,40}$/.test(voter)) {
      const mv = (await env.SHOWDB.prepare("SELECT sub_id,score,a_off FROM votes WHERE show_id=? AND voter=?").bind(cur.id, voter).all()).results || [];
      out.my = Object.fromEntries(mv.map((r) => [playVoteKey(r.sub_id, r.a_off), r.score]));
    }
    if (res.ranking.length) { out.leaderboard = res.ranking; out.winner = res.winner; }
  } else if (up) { out.phase = "upcoming"; out.show = prep(up); }
  const q = (await env.SHOWDB.prepare("SELECT id,artist,title,tier,kind,explicit,photo_bytes FROM submissions WHERE status='queued' ORDER BY CASE kind WHEN 'rerun' THEN 2 WHEN 'extra' THEN 1 ELSE 0 END, CASE tier WHEN 'super' THEN 0 WHEN 'cut' THEN 1 ELSE 2 END, COALESCE(paid_ms,created_ms), created_ms LIMIT 300").all()).results || [];
  out.queue = spreadByArtist(q).map((r) => ({ artist: r.artist, title: r.title, tier: r.tier, extra: r.kind === "extra", explicit: !!r.explicit })).slice(0, 30);
  out.queue_n = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM submissions WHERE status='queued'").first()).n;
  if (last) {
    const L = JSON.parse(last.lineup); const r = last.results ? JSON.parse(last.results) : await computeResults(env, last, L);
    out.last = { id: last.id, start_ms: last.start_ms, ranking: r.ranking.slice(0, 10), winner: r.winner, photo_id: r.winner ? r.winner.sub_id : null };
    if (!out.leaderboard && !cur) { out.leaderboard = r.ranking; out.winner = r.winner; }
  }
  try { await endExpiredSponsors(env, now); out.sponsors = await activeSponsorNames(env, now); } catch (e) { out.sponsors = []; }
  try {
    const st = await todayPlayStats(env, now);
    out.songs_played_today = st.songs_played;
    out.artists_today = st.artists;
    out.today_ct = st.date;
  } catch (e) {}
  return json(out);
}

async function serveBlob(env, request, key, type, cache) {
  const meta = await env.SHOWAUDIO.getWithMetadata(key, "arrayBuffer");
  const buf = meta.value; if (!buf) return new Response("Not found", { status: 404 });
  const u = new Uint8Array(buf.slice(0, 12));
  const ct = type || (meta.metadata && meta.metadata.type) || (u[0] === 0x52 && u[1] === 0x49 && u[8] === 0x57 ? "audio/wav" : "audio/mpeg");
  const h = { "content-type": ct, "accept-ranges": "bytes", "cache-control": cache, "x-content-type-options": "nosniff", "x-robots-tag": "noindex" };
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

async function audioAllowed(env, request, id) {
  if (await isAdmin(env, request)) return true;
  if (id.startsWith("F-")) { const n = Date.now(); const sh = await env.SHOWDB.prepare("SELECT 1 x FROM shows WHERE start_ms<=? AND start_ms+dur_ms>?").bind(n + 90000, n - 600000).first(); return !!sh; }
  const s = await env.SHOWDB.prepare("SELECT show_id FROM submissions WHERE id=?").bind(id).first();
  if (!s || !s.show_id) return false;
  const sh = await env.SHOWDB.prepare("SELECT start_ms,dur_ms FROM shows WHERE id=?").bind(s.show_id).first();
  const now = Date.now();
  return !!sh && now >= sh.start_ms - 90000 && now < sh.start_ms + sh.dur_ms + 600000;
}

async function handleVote(env, request) {
  let b; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const score = parseInt(b.score, 10), voter = String(b.voter || ""), showId = String(b.show || ""), subId = String(b.sub || "");
  if (!(score >= 1 && score <= 10) || !/^[a-z0-9-]{8,40}$/.test(voter) || voter === HOUSE_AUTO_VOTER) return json({ ok: false, error: "Bad vote" }, 400);
  try { await ensureVotesSchema(env); } catch (e) {}
  const row = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(showId).first();
  if (!row) return json({ ok: false, error: "No such show" }, 404);
  const now = Date.now();
  const it = votableItem(JSON.parse(row.lineup).items || [], row.start_ms, now, subId);
  if (!it) return json({ ok: false, error: "Voting for this song is closed." }, 409);
  const aOff = Number(it.a_off) || 0;
  const have = await env.SHOWDB.prepare("SELECT 1 x FROM votes WHERE show_id=? AND sub_id=? AND voter=? AND a_off=?").bind(showId, subId, voter, aOff).first();
  if (!have) { const ih = await ipHash(request, env); if (!(await rateHit(env, `v:${showId}:${subId}:${aOff}:${ih}`, 15, 7200e3))) return json({ ok: false, error: "Too many votes from this connection." }, 429); }
  await env.SHOWDB.prepare("INSERT INTO votes(show_id,sub_id,voter,score,ts,a_off) VALUES(?,?,?,?,?,?) ON CONFLICT(show_id,sub_id,voter,a_off) DO UPDATE SET score=excluded.score, ts=excluded.ts").bind(showId, subId, voter, score, now, aOff).run();
  const firstOff = firstPlayOff(JSON.parse(row.lineup).items || []);
  const firstA = firstOff.has(subId) ? firstOff.get(subId) : null;
  const t = (it.filler || firstA == null)
    ? await env.SHOWDB.prepare("SELECT COUNT(*) n, AVG(score) avg FROM votes WHERE show_id=? AND sub_id=?").bind(showId, subId).first()
    : await env.SHOWDB.prepare("SELECT COUNT(*) n, AVG(score) avg FROM votes WHERE show_id=? AND sub_id=? AND (a_off=? OR a_off=0)").bind(showId, subId, firstA).first();
  return json({ ok: true, n: t.n, avg: t.avg, a_off: aOff, replay: firstA != null && firstA !== aOff && aOff !== 0 });
}

async function handleStatus(env, request, ctx) {
  const u = new URL(request.url); const o = u.searchParams.get("o"), id = u.searchParams.get("id"), t = u.searchParams.get("t");
  const out = { ok: true }; const c = await cfg(env);
  if (o) {
    let ord = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(o).first();
    if (ord && ord.status === "pending") { const r = await orderPaid(env, ord.sq_order_id, ord.cents); if (r.paid) { await settleOrder(env, ord, r.payment_id, ctx); ord = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(o).first(); } }
    if (ord) {
      out.order = { kind: ord.kind, product: ord.product, status: ord.status, delivery: ord.delivery, cents: ord.cents, pay_url: ord.status === "pending" ? ord.pay_url : null };
      const extra = sponsorStatusExtra(ord);
      if (extra) out.order.sponsor = extra;
    }
  }
  if (id && t) {
    const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=? AND token=?").bind(id, t).first();
    if (s) {
      let pos = null;
      if (s.status === "queued") { const q = spreadByArtist((await env.SHOWDB.prepare("SELECT id,artist,tier,kind FROM submissions WHERE status='queued' ORDER BY CASE kind WHEN 'rerun' THEN 2 WHEN 'extra' THEN 1 ELSE 0 END, CASE tier WHEN 'super' THEN 0 WHEN 'cut' THEN 1 ELSE 2 END, COALESCE(paid_ms,created_ms), created_ms").all()).results || []); pos = q.findIndex((x) => x.id === id) + 1; }
      out.slot = await slotInfo(env, s.id, c); out.slot_text = slotText(out.slot);
      out.sub = { id: s.id, artist: s.artist, title: s.title, tier: s.tier, kind: s.kind, status: s.status, position: pos, show_label: fmtClock(c.show_time), avg: s.avg_score, votes: s.vote_count, rank: s.rank };
    }
  }
  return json(out);
}

async function handlePay(env, request) {
  let b; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=? AND token=?").bind(String(b.id || ""), String(b.t || "")).first();
  if (!s || s.kind !== "main" || !["queued"].includes(s.status)) return json({ ok: false, error: "That song can't be upgraded right now (the lineup may already be locked)." }, 400);
  const want = String(b.tier || ""); if (!["cut", "super"].includes(want)) return json({ ok: false, error: "Pick a spot." }, 400);
  if (TIERS[want].rank >= TIERS[s.tier].rank) return json({ ok: false, error: "You already have that spot or better." }, 400);
  const cents = TIERS[want].cents - (s.tier === "cut" ? TIERS.cut.cents : 0);
  const ord = "ORD" + rid(8); const origin = showBase(env);
  await env.SHOWDB.prepare("INSERT INTO orders(id,kind,product,cents,email,name,sub_id,answers,status,created_ms) VALUES(?,?,?,?,?,?,?,?,'pending',?)").bind(ord, "tier", want, cents, s.email, s.artist, s.id, "{}", Date.now()).run();
  try {
    const l = await createLink(env, { ref: ord, name: `Music Review Show: ${TIERS[want].name}`, cents, email: s.email, redirect: `${origin}/thanks/?o=${ord}&id=${s.id}&t=${s.token}` });
    await env.SHOWDB.prepare("UPDATE orders SET pay_url=?, sq_order_id=? WHERE id=?").bind(l.url, l.sq_order_id, ord).run();
    return json({ ok: true, pay_url: l.url });
  } catch (e) { await env.SHOWDB.prepare("DELETE FROM orders WHERE id=?").bind(ord).run(); return json({ ok: false, error: "Payment is not available right now." }, 502); }
}

async function admin(env, request, ctx, parts) {
  if (!(await isAdmin(env, request))) {
    const denied = await denyCohostAdmin(env, request);
    if (denied) return denied;
    return json({ ok: false, error: "Unauthorized" }, 401);
  }
  // Co-host / view-as tokens never use this path; only Danny's admin session or tick/admin key.
  const sub = parts[1] || ""; const u = new URL(request.url);
  let b = {}; if (request.method === "POST" && sub !== "media") { try { b = await request.json(); } catch (e) {} }
  if (sub === "queue") {
    const subs = (await env.SHOWDB.prepare("SELECT id,created_ms,artist,email,title,tier,kind,status,show_id,duration_s,paid_cents,explicit,photo_bytes,video_bytes,video_ready,audio_ready,link_url,youtube_url,avg_score,vote_count,rank FROM submissions WHERE status IN ('queued','locked','pending','played') ORDER BY created_ms DESC LIMIT 200").all()).results || [];
    const shows = (await env.SHOWDB.prepare("SELECT id,start_ms,dur_ms,status,reminders_sent,results_sent FROM shows ORDER BY start_ms DESC LIMIT 10").all()).results || [];
    return json({ ok: true, subs, shows, cfg: await cfg(env) });
  }
  if (sub === "remove" && request.method === "POST") {
    const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(String(b.id || "")).first();
    if (!s) return json({ ok: false, error: "Not found" }, 404);
    if (s.status === "locked") { const sh = await env.SHOWDB.prepare("SELECT start_ms, lineup FROM shows WHERE id=?").bind(s.show_id).first(); if (sh && sh.start_ms <= Date.now()) { let it = null; try { it = JSON.parse(sh.lineup).items.find((i) => i.sub_id === s.id); } catch (e) {} if (it && it.a_off > Date.now() - sh.start_ms + 60000) { /* not on air yet: safe to pull */ } else return json({ ok: false, error: "That song is already on air or about to start." }, 400); } }
    await env.SHOWDB.prepare("UPDATE submissions SET status='removed' WHERE id=?").bind(s.id).run();
    if (s.show_id && s.status === "locked") await rebuildLineup(env, s.show_id);
    return json({ ok: true });
  }
  if (sub === "convert-queue") {
    await ensureCols(env);
    const rows = (await env.SHOWDB.prepare("SELECT id,title,artist,duration_s,audio_bytes,video_bytes,audio_ready,video_ready,status,show_id FROM submissions WHERE status IN ('queued','locked','pending','coach') AND (IFNULL(audio_ready,1)=0 OR (IFNULL(video_bytes,0)>0 AND IFNULL(video_ready,0)=0)) ORDER BY created_ms LIMIT 20").all()).results || [];
    return json({ ok: true, items: rows });
  }
  if (sub === "media" && request.method === "POST") {
    await ensureCols(env);
    let f; try { f = await request.formData(); } catch (e) { return json({ ok: false, error: "Bad upload" }, 400); }
    const id = String(f.get("id") || "");
    const kind = String(f.get("kind") || "");
    const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(id).first();
    if (!s) return json({ ok: false, error: "Not found" }, 404);
    const file = f.get("file");
    const readyOnly = String(f.get("ready") || "") === "1" && !(file && file.size);
    const durIn = parseFloat(f.get("duration") || "0");
    if (kind === "audio") {
      if (file && typeof file === "object" && file.size > 0) {
        const buf = await file.arrayBuffer();
        await env.SHOWAUDIO.put("audio:" + id, buf, { metadata: { type: "audio/mpeg" } });
        const info = C.parseMp3(buf);
        const dur = Math.max(durIn > 0 && durIn < 900 ? durIn : 0, info && info.seconds ? info.seconds : 0, s.duration_s || 0);
        await env.SHOWDB.prepare("UPDATE submissions SET audio_bytes=?, audio_ready=1, duration_s=? WHERE id=?").bind(buf.byteLength, dur || s.duration_s, id).run();
      } else if (readyOnly) {
        const dur = durIn > 0 && durIn < 900 ? durIn : s.duration_s;
        await env.SHOWDB.prepare("UPDATE submissions SET audio_ready=1, duration_s=? WHERE id=?").bind(dur || s.duration_s, id).run();
      } else return json({ ok: false, error: "No file" }, 400);
      try { await ensureShow(env, Date.now()); } catch (e) {}
      return json({ ok: true });
    }
    if (kind === "video") {
      if (file && typeof file === "object" && file.size > 0) {
        const buf = await file.arrayBuffer();
        await env.SHOWAUDIO.put("video:" + id, buf, { metadata: { type: "video/mp4" } });
        await env.SHOWDB.prepare("UPDATE submissions SET video_bytes=?, video_ready=1 WHERE id=?").bind(buf.byteLength, id).run();
      } else if (readyOnly) {
        await env.SHOWDB.prepare("UPDATE submissions SET video_ready=1 WHERE id=?").bind(id).run();
      } else return json({ ok: false, error: "No file" }, 400);
      if (s.show_id) {
        const row = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(s.show_id).first();
        if (row && row.lineup) {
          try {
            const L = JSON.parse(row.lineup); let ch = false;
            for (const it of (L.items || [])) { if (it.sub_id === id && !it.video) { it.video = true; ch = true; } }
            if (ch) await env.SHOWDB.prepare("UPDATE shows SET lineup=? WHERE id=?").bind(JSON.stringify(L), row.id).run();
          } catch (e) {}
        }
        try { await rebuildLineup(env, s.show_id); } catch (e) {}
      }
      return json({ ok: true });
    }
    return json({ ok: false, error: "Bad kind" }, 400);
  }
  if (sub === "settings" && request.method === "POST") {
    const upd = {};
    if (b.show_time !== undefined) { if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(b.show_time))) return json({ ok: false, error: "Time like 20:00" }, 400); const [h, m] = String(b.show_time).split(":"); upd.show_time = `${+h}:${m}`; }
    if (b.end_time !== undefined) { if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(b.end_time))) return json({ ok: false, error: "End time like 0:00 (midnight)" }, 400); const [h, m] = String(b.end_time).split(":"); upd.end_time = `${+h}:${m}`; }
    if (b.test_len_min !== undefined) upd.test_len_min = Math.max(3, Math.min(120, parseInt(b.test_len_min, 10) || 15));
    if (b.show_name !== undefined) upd.show_name = C.cleanText(b.show_name, 80);
    if (b.tagline !== undefined) upd.tagline = C.cleanText(b.tagline, 120);
    if (b.lock_min !== undefined) upd.lock_min = Math.max(2, Math.min(240, parseInt(b.lock_min, 10) || 30));
    if (b.extra_dollars !== undefined) upd.extra_cents = Math.max(100, Math.min(5000, Math.round((parseFloat(b.extra_dollars) || 5) * 100)));
    if (b.enabled !== undefined) upd.enabled = b.enabled ? "1" : "0";
    if (b.test_start_in_s !== undefined) upd.override_ms = Date.now() + Math.max(20, Math.min(86400, parseInt(b.test_start_in_s, 10) || 60)) * 1000;
    if (b.clear_override) upd.override_ms = 0;
    for (const [k, v] of Object.entries(upd)) await setSetting(env, k, v);
    return json({ ok: true, cfg: await cfg(env) });
  }
  if (sub === "earnings") {
    const rows = (await env.SHOWDB.prepare("SELECT kind, product, COUNT(*) n, SUM(cents) cents FROM orders WHERE status='paid' AND sq_order_id NOT LIKE 'TEST-%' GROUP BY kind, product").all()).results || [];
    const test = (await env.SHOWDB.prepare("SELECT COUNT(*) n, COALESCE(SUM(cents),0) cents FROM orders WHERE status='paid' AND sq_order_id LIKE 'TEST-%'").first());
    const day = (await env.SHOWDB.prepare("SELECT paid_ms, cents FROM orders WHERE status='paid' AND sq_order_id NOT LIKE 'TEST-%'").all()).results || [];
    const by = {}; for (const r of day) { const k = new Date(r.paid_ms).toLocaleDateString("en-CA", { timeZone: "America/Chicago" }); by[k] = (by[k] || 0) + r.cents; }
    try { await env.SHOWDB.prepare("ALTER TABLE orders ADD COLUMN ref TEXT").run(); } catch (e) {}
    const recent = (await env.SHOWDB.prepare("SELECT id,kind,product,cents,email,name,status,created_ms,paid_ms,delivery,delivery_err,ref FROM orders ORDER BY created_ms DESC LIMIT 40").all()).results || [];
    return json({ ok: true, rows, by_day: by, test, total: rows.reduce((a, r) => a + r.cents, 0), recent });
  }
  if (sub === "refund" && request.method === "POST") {
    const o = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(String(b.order || "")).first();
    if (!o || !o.sq_order_id || o.sq_order_id.startsWith("TEST-")) return json({ ok: false, error: "No such Square order" }, 404);
    const res = await (await import("../../_lib/showsq.js")).refundOrder(env, o.sq_order_id, b.confirm === true, "Payment test refund");
    if (res.refund) await env.SHOWDB.prepare("UPDATE orders SET status='refunded' WHERE id=?").bind(o.id).run();
    return json({ order: { id: o.id, status: o.status, cents: o.cents, sq_order_id: o.sq_order_id, created_ms: o.created_ms, paid_ms: o.paid_ms, sq_payment_id: o.sq_payment_id }, ...res });
  }
  if (sub === "chat" && request.method === "POST") {
    const op = String(b.op || "list").replace(/[^a-z]/g, "");
    try {
      const r = await fetch(`${C.showBase(env)}/chat/admin/${op}`, { method: "POST", headers: { "x-tick-key": env.SHOW_TICK_KEY || "", "content-type": "application/json" }, body: JSON.stringify(b) });
      return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
    } catch (e) { return json({ ok: false, error: "Chat service unreachable" }, 502); }
  }
  if (sub === "sqtest") {
    try { const l = await createLink(env, { ref: "SQTEST" + rid(4), name: "Music Review Show: Cut the Line (link test, do not pay)", cents: 1000, email: C.DANNY, redirect: C.showBase(env) + "/thanks/?o=SQTEST" }); const r = await fetch(l.url, { redirect: "manual" }); return json({ ok: true, url: l.url, order_id: l.sq_order_id, http: r.status }); }
    catch (e) { return json({ ok: false, error: String(e).slice(0, 300) }, 502); }
  }
  if (sub === "mailtest") {
    const ok = await sendMail(env, { to: C.DANNY, subject: "TEST: DANNYREESE70 LIVE email check", html: (await import("../../_lib/showmail.js")).wrap("<p>This is a test email from the show system. If you can read this, show emails are working.</p>") });
    return json({ ok });
  }
  if (sub === "mails") return json({ ok: true, mails: (await env.SHOWDB.prepare("SELECT id,ts,to_addr,subject,status,substr(body,1,1500) body FROM mail_log ORDER BY id DESC LIMIT 30").all()).results || [] });
  if (sub === "markpaid" && request.method === "POST") {
    const ord = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(String(b.id || "")).first();
    if (!ord) return json({ ok: false, error: "Not found" }, 404);
    return json({ ok: true, ...(await settleOrder(env, ord, "admin-manual", ctx)) });
  }
  if (sub === "resend" && request.method === "POST") { await env.SHOWDB.prepare("UPDATE orders SET delivery='pending', delivery_err=NULL WHERE id=? AND status='paid' AND kind='coach'").bind(String(b.id || "")).run(); return json({ ok: true }); }
  if (sub === "sponsors") {
    if (request.method === "POST") return json(await updateSponsorPlace(env, b));
    return json({ ok: true, sponsors: await listAdminSponsors(env) });
  }
  if (sub === "sponsor-media" && request.method === "POST") return json(await handleStaffSponsorMedia(env, request));
  if (sub === "live-sponsors") return json({ ok: true, sponsors: await listDeskSponsors(env) });
  if (sub === "sponsor-post" && request.method === "POST") {
    const r = await postPaidSponsorChat(env, b && b.id, "DANNYREESE70");
    return json({ ok: !!r.ok, error: r.error || undefined, posted: !!r.posted, read_line: r.read_line }, r.status || (r.ok ? 200 : 400));
  }
  if (sub === "meg-payouts" || sub === "meg-tip-payouts" || sub === "cohost-token" || sub === "cohost-settings" || sub === "paymeg" || sub === "paymegtips") {
    const r = await handleAdminMeg(env, request, sub, b, validSession);
    if (r) return r;
  }
  return json({ ok: false, error: "Unknown" }, 404);
}


const LID_OK = /^[a-zA-Z0-9_-]{8,40}$/;
const LISTEN_MS = 75000;
let listenersReady = false;
async function ensureListeners(env) {
  if (listenersReady) return;
  try { await env.SHOWDB.prepare("CREATE TABLE IF NOT EXISTS listeners (id TEXT PRIMARY KEY, last_ms INTEGER NOT NULL)").run(); } catch (e) {}
  try { await env.SHOWDB.prepare("CREATE INDEX IF NOT EXISTS idx_listeners_last ON listeners(last_ms)").run(); } catch (e) {}
  listenersReady = true;
}
async function listenCount(env, now) {
  const row = await env.SHOWDB.prepare("SELECT COUNT(*) n FROM listeners WHERE last_ms>?").bind(now - LISTEN_MS).first();
  return (row && row.n) || 0;
}
async function handlePing(env, request) {
  await ensureListeners(env);
  const now = Date.now();
  if (request.method === "POST") {
    let id = "";
    try { const b = await request.json(); id = String((b && b.id) || ""); } catch (e) {}
    if (!LID_OK.test(id)) return json({ ok: false, error: "bad id" }, 400);
    const prev = await env.SHOWDB.prepare("SELECT last_ms FROM listeners WHERE id=?").bind(id).first();
    if (!prev || now - prev.last_ms > 20000) {
      await env.SHOWDB.prepare("INSERT INTO listeners(id,last_ms) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET last_ms=excluded.last_ms").bind(id, now).run();
    }
    if (Math.random() < 0.08) {
      try { await env.SHOWDB.prepare("DELETE FROM listeners WHERE last_ms<?").bind(now - LISTEN_MS).run(); } catch (e) {}
    }
  } else if (request.method !== "GET") {
    return json({ ok: false, error: "method" }, 405);
  }
  return json({ ok: true, n: await listenCount(env, now) });
}


const CASTER_SITE = "https://liveonairradiomusicreview.ismyradio.com";
const CASTER_STREAMS = [
  "https://morcast.caster.fm:14410/OjTxY",
  "http://morcast.caster.fm:14410/OjTxY",
  "http://192.69.194.237:14410/OjTxY",
];

function cookieFrom(res) {
  const list = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const one = res.headers.get("set-cookie");
  const all = list && list.length ? list : (one ? [one] : []);
  return all.map((c) => String(c).split(";")[0].trim()).filter(Boolean).join("; ");
}

async function casterListenerToken() {
  const home = await fetch(CASTER_SITE + "/", { headers: { "user-agent": "dr70-show/1", accept: "text/html" } });
  if (!home.ok) return "";
  const html = await home.text();
  const m = html.match(/name=["']_token["']\s+value=["']([^"']+)/i) || html.match(/value=["']([^"']+)["']\s+name=["']_token["']/i);
  const formTok = m ? m[1] : "";
  if (!formTok) return "";
  const auth = await fetch(CASTER_SITE + "/stream_auth", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "x-csrf-token": formTok,
      "x-requested-with": "XMLHttpRequest",
      origin: CASTER_SITE,
      referer: CASTER_SITE + "/",
      accept: "application/json",
      "user-agent": "dr70-show/1",
      cookie: cookieFrom(home),
    },
    body: new URLSearchParams({ _token: formTok }).toString(),
  });
  if (!auth.ok) return "";
  const j = await auth.json().catch(() => null);
  return (j && typeof j.token === "string" && j.token) || "";
}

function isAudioResponse(r) {
  if (!r || !r.ok) return false;
  const ct = (r.headers.get("content-type") || "").toLowerCase();
  if (!ct) return true;
  return ct.includes("audio") || ct.includes("mpeg") || ct.includes("octet-stream") || ct.includes("icy");
}

async function openCasterStream() {
  let listenTok = "";
  try { listenTok = await casterListenerToken(); } catch (e) { listenTok = ""; }
  const q = listenTok ? ("?token=" + encodeURIComponent(listenTok)) : "";
  const headers = { "user-agent": "dr70-show/1", accept: "audio/mpeg,*/*", "icy-metadata": "1" };
  const urls = [];
  for (const base of CASTER_STREAMS) {
    if (q) urls.push(base + q);
    urls.push(base);
  }
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers });
      if (isAudioResponse(r)) return r;
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
    } catch (e) {}
  }
  return null;
}

async function handleRadioAudio() {
  const src = await openCasterStream();
  if (!src) {
    return new Response("The radio stream is not available right now. Please try again in a minute.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const h = new Headers();
  const ct = src.headers.get("content-type") || "audio/mpeg";
  h.set("content-type", /audio|mpeg|octet-stream|icy/i.test(ct) ? ct : "audio/mpeg");
  h.set("cache-control", "no-store");
  h.set("accept-ranges", "none");
  for (const k of ["icy-name", "icy-genre", "icy-br", "ice-audio-info", "icy-metaint"]) {
    const v = src.headers.get(k);
    if (v) h.set(k, v);
  }
  return new Response(src.body, { status: 200, headers: h });
}

export async function onRequest({ request, env, params, waitUntil }) {
  const ctx = { waitUntil: (p) => waitUntil(p) };
  const parts = params.path || []; const sub = parts[0] || ""; const url = new URL(request.url);
  try {
    if (sub === "staff") return await handleStaffApi(env, request, parts);
    if (sub === "radio") {
      const ts = parseInt(await getSetting(env, "radio_live_ms", "0"), 10) || 0;
      // 30s window: beats fire every 15s while the source is actually sending audio.
      // ice_source also POSTs radio-down immediately on disconnect.
      const live = ts > 0 && Date.now() - ts < 30000;
      return json({ ok: true, live, listen: "https://free.my-control-panel.eu/public/free_live_on_air_radio_music_review_24c66" }, 200, { "cache-control": "public, max-age=5" });
    }
    if (sub === "radio-beat" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      await setSetting(env, "radio_live_ms", String(Date.now()));
      return json({ ok: true });
    }
    if (sub === "radio-down" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      await setSetting(env, "radio_live_ms", "0");
      return json({ ok: true, live: false });
    }
    if (sub === "radio-audio") return await handleRadioAudio();
    if (sub === "ping") return await handlePing(env, request);
    if (sub === "state") return await publicState(env, request, ctx);
    if (sub === "stats") {
      const now = Date.now();
      const st = await todayPlayStats(env, now);
      return json({ ok: true, now, date: st.date, timezone: "America/Chicago", songs_played: st.songs_played, artists: st.artists, wording: `Songs played today: ${st.songs_played}  •  Artists today: ${st.artists}` });
    }
    if (sub === "order" && request.method === "POST") return await handleOrder(env, request, ctx);
    if (sub === "vote" && request.method === "POST") return await handleVote(env, request);
    if (sub === "status") return await handleStatus(env, request, ctx);
    if (sub === "pay" && request.method === "POST") return await handlePay(env, request);
    if (sub === "photo" && parts[1]) {
      const id = parts[1].replace(/\.\w+$/, "");
      if (!id.startsWith("F-")) {
        const s = await env.SHOWDB.prepare("SELECT status FROM submissions WHERE id=?").bind(id).first();
        if (!s || !["queued", "locked", "played"].includes(s.status)) return new Response("Not found", { status: 404 });
      }
      const m = await env.SHOWAUDIO.getWithMetadata("photo:" + id, "arrayBuffer"); if (!m.value) return new Response("Not found", { status: 404 });
      return new Response(m.value, { headers: { "content-type": (m.metadata && m.metadata.type) || "image/jpeg", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
    }
    if (sub === "audio" && parts[1]) { const id = parts[1].replace(/\.\w+$/, ""); if (!(await audioAllowed(env, request, id))) return new Response("Not available yet", { status: 403 }); return await serveBlob(env, request, "audio:" + id, null, "private, max-age=3600"); }
    if (sub === "video" && parts[1]) { const id = parts[1].replace(/\.\w+$/, ""); if (!(await audioAllowed(env, request, id))) return new Response("Not available yet", { status: 403 }); return await serveBlob(env, request, "video:" + id, null, "private, max-age=3600"); }
    if (sub === "tts" && parts[1]) { const id = parts[1].replace(/\.\w+$/, ""); return await serveBlob(env, request, "tts:" + id, null, "public, max-age=600"); }
    if (sub === "testpay" && env.PAY_MODE === "test") {
      const ord = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(url.searchParams.get("ord") || "").first();
      if (!ord) return new Response("no order", { status: 404 });
      if (url.searchParams.get("go") === "1") { await settleOrder(env, ord, "TESTPAY-" + rid(6), ctx); const s = ord.sub_id ? await env.SHOWDB.prepare("SELECT token FROM submissions WHERE id=?").bind(ord.sub_id).first() : null; return Response.redirect(`${C.showBase(env)}/thanks/?o=${ord.id}` + (s ? `&id=${ord.sub_id}&t=${s.token}` : ""), 302); }
      return new Response(`<!doctype html><meta name=viewport content="width=device-width"><body style="font:18px sans-serif;padding:20px"><h2>TEST checkout (preview only)</h2><p>${ord.product} · $${(ord.cents / 100).toFixed(2)} · no real charge.</p><a href="?ord=${ord.id}&go=1" style="font-size:22px">Pay $${(ord.cents / 100).toFixed(2)} (test)</a>`, { headers: { "content-type": "text/html" } });
    }
    if (sub === "tip" && request.method === "POST") {
      const ipH = await ipHash(request, env);
      if (!(await rateHit(env, "tip:" + ipH, 20, 86400e3))) return json({ ok: false, error: "Too many tries today. Please come back tomorrow." }, 429);
      return await handleTipCheckout(env, request);
    }
    if (sub === "sponsor" && request.method === "POST") {
      const ipH = await ipHash(request, env);
      if (!(await rateHit(env, "sponsor:" + ipH, 20, 86400e3))) return json({ ok: false, error: "Too many tries today. Please come back tomorrow." }, 429);
      return await handleSponsorCheckout(env, request);
    }
    if (sub === "sponsor-lookup" && request.method === "POST") {
      const ipH = await ipHash(request, env);
      if (!(await rateHit(env, "sponsor-lookup:" + ipH, 40, 86400e3))) return json({ ok: false, error: "Too many tries today. Please come back tomorrow." }, 429);
      return await handleSponsorLookup(env, request);
    }
    if (sub === "sponsor-update" && request.method === "POST") {
      const ipH = await ipHash(request, env);
      if (!(await rateHit(env, "sponsor-update:" + ipH, 20, 86400e3))) return json({ ok: false, error: "Too many tries today. Please come back tomorrow." }, 429);
      return await handleSponsorUpdate(env, request);
    }
    if (sub === "sponsor-media" && parts[1]) return await serveSponsorMedia(env, request, parts[1].replace(/\.[^./]+$/, ""));
    if (sub === "sponsor-review") return await handleSponsorReview(env, request);
    if (sub === "sponsor-pending") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      await ensureSponsorTable(env);
      await endExpiredSponsors(env);
      return json({ ok: true, need: await pendingForIngest(env), drop: await expiredSponsorIds(env) });
    }
    if (sub === "sponsor-remind" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      return json(await sendUnpaidSponsorReminders(env));
    }
    if (sub === "sponsor-activate" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false }, 400); }
      return json(await markIngested(env, b.id, b.ok !== false, b.error));
    }
    if (sub === "tick" && request.method === "POST") { if (!(await isAdmin(env, request))) return json({ ok: false }, 401); return json(await tick(env, ctx)); }
    if (sub === "tts-pending") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      const subs = (await env.SHOWDB.prepare("SELECT id,artist,title,tier,explicit FROM submissions WHERE status IN ('queued','locked') ORDER BY created_ms DESC LIMIT 60").all()).results || [];
      const have = Object.fromEntries(((await env.SHOWDB.prepare("SELECT k,v FROM settings WHERE k LIKE 'tts_%'").all()).results || []).map((r) => [r.k.slice(4), r.v]));
      const need = []; const seen = new Set();
      try {
        const shows = (await env.SHOWDB.prepare("SELECT lineup FROM shows WHERE status='locked' AND start_ms+dur_ms>?").bind(Date.now() - 60000).all()).results || [];
        for (const sh of shows) {
          let L = {}; try { L = JSON.parse(sh.lineup); } catch (e) { continue; }
          for (const it of L.items || []) {
            const id = clipKey(it); const text = it.announce; const h = it.clip_h || C.hashInt(String(text || "")).toString(36);
            if (!id || !text || seen.has(id)) continue;
            seen.add(id);
            if (have[id] !== h) need.push({ id, hash: h, text });
          }
        }
      } catch (e) {}
      for (const f of (await env.SHOWDB.prepare("SELECT * FROM filler WHERE active=1 ORDER BY id").all()).results || []) { for (let i = 0; i < 3; i++) { const text = fillerAnnounce(f, i); const h = C.hashInt(text).toString(36); const key = f.id + "-" + i; if (seen.has(key)) continue; if (have[key] !== h) need.push({ id: key, hash: h, text }); } }
      for (const s of subs) { const h = clipHash(s, true); if (seen.has(s.id)) continue; if (have[s.id] !== h) need.push({ id: s.id, hash: h, text: C.announceText(s, true) }); }
      return json({ ok: true, need });
    }
    if (sub === "tts-put" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      const id = url.searchParams.get("id") || "", h = url.searchParams.get("h") || ""; const buf = await request.arrayBuffer();
      if (!/^([a-z0-9]{10}(-sp)?|F-[a-z0-9-]{1,48}-s-[0-2]|F-[a-z0-9-]{1,40}-[0-2])$/.test(id) || !/^[a-z0-9]{1,8}$/.test(h) || buf.byteLength < 2000 || buf.byteLength > 2e6) return json({ ok: false, error: "bad" }, 400);
      await env.SHOWAUDIO.put("tts:" + id, buf); await setSetting(env, "tts_" + id, h); return json({ ok: true });
    }
    if (sub === "filler-put" && request.method === "POST") {
      if (!isTick(env, request)) return json({ ok: false }, 401);
      const id = "F-" + (url.searchParams.get("slug") || "").replace(/[^a-z0-9-]/g, "").slice(0, 36); const kind = url.searchParams.get("kind") || "audio";
      const buf = await request.arrayBuffer();
      if (id.length < 3 || buf.byteLength < 1000 || buf.byteLength > 24e6) return json({ ok: false, error: "bad" }, 400);
      if (kind === "photo") { await env.SHOWAUDIO.put("photo:" + id, buf, { metadata: { type: sniffImg(new Uint8Array(buf.slice(0, 16))) || "image/jpeg" } }); await env.SHOWDB.prepare("UPDATE filler SET photo_bytes=? WHERE id=?").bind(buf.byteLength, id).run(); return json({ ok: true }); }
      const dur = parseFloat(url.searchParams.get("dur") || "0"); const title = C.cleanText(url.searchParams.get("title"), 80);
      if (!(dur > 10 && dur < 900) || !title) return json({ ok: false, error: "dur/title" }, 400);
      await env.SHOWAUDIO.put("audio:" + id, buf);
      await env.SHOWDB.prepare("INSERT INTO filler(id,title,artist,duration_s,active,created_ms) VALUES(?,?,?,?,1,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, duration_s=excluded.duration_s, active=1").bind(id, title, "DANNYREESE70", dur, Date.now()).run();
      return json({ ok: true, id });
    }
    if (sub === "feed") {
      if (!(await isAdmin(env, request))) return json({ ok: false }, 401);
      const row = url.searchParams.get("show") ? await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(url.searchParams.get("show")).first() : await env.SHOWDB.prepare("SELECT * FROM shows WHERE start_ms+dur_ms>? ORDER BY start_ms LIMIT 1").bind(Date.now()).first();
      if (!row) return json({ ok: true, show: null });
      const L = JSON.parse(row.lineup); const o = url.origin; const tk = url.searchParams.get("k") || "";
      const q = tk ? "?k=" + encodeURIComponent(tk) : "";
      const feed = [{ type: "host", at_ms: row.start_ms, window_ms: C.SEG.intro, url: `${o}/show/host/intro_${L.intro_v}.mp3`, text: L.intro_text }];
      for (const it of L.items) {
        feed.push({ type: "host", at_ms: row.start_ms + it.a_off, window_ms: C.SEG.announce, url: `${o}/api/show/tts/${clipKey(it)}${q}`, text: it.announce, artist: it.artist, title: it.title, photo: it.photo ? `${o}/api/show/photo/${it.media_id || it.sub_id}` : null, explicit: it.explicit });
        feed.push({ type: "song", at_ms: row.start_ms + it.s_off, duration_ms: it.dur_ms, url: `${o}/api/show/audio/${it.media_id || it.sub_id}${q}`, artist: it.artist, title: it.title, photo: it.photo ? `${o}/api/show/photo/${it.media_id || it.sub_id}` : null, explicit: it.explicit, sub_id: it.sub_id });
        feed.push({ type: "result", at_ms: row.start_ms + it.r_off, window_ms: C.SEG.result, sub_id: it.sub_id, artist: it.artist, title: it.title, photo: it.photo ? `${o}/api/show/photo/${it.media_id || it.sub_id}` : null, explicit: it.explicit, note: "clip: /show/host/result_<band>.mp3 where band=none or avg rounded to .5 with _ for the dot (e.g. result_7_5.mp3)" });
      }
      feed.push({ type: "host", at_ms: row.start_ms + L.final_off, window_ms: C.SEG.final, url: `${o}/show/host/final_${L.final_v}.mp3`, text: C.FINAL_VARIANTS[L.final_v] });
      return json({ ok: true, show: { id: row.id, start_ms: row.start_ms, dur_ms: row.dur_ms, status: row.status }, feed });
    }
    if (sub === "admin") return await admin(env, request, ctx, parts);
    return json({ ok: false, error: "Not found" }, 404);
  } catch (e) {
    return json({ ok: false, error: "Something went wrong. Please try again.", detail: String(e && e.message || e).slice(0, 160) }, 500);
  }
}
