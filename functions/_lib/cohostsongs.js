// Meg's co-host song library. Songs live here until she taps Add to lineup,
// which creates a normal queued submission in her artist name (no approval).
import { MEG_REF, MEG_EMAILS, json, forbidden, cohostName, getProfile } from "./staff.js";
import { rid, cleanText, MAX_AUDIO, MAX_SONG_S, allowAudio, sniffAudio, audioAlreadyPlayable, fileExt, parseMp3 } from "./showcfg.js";
import { ensureShow, songIsBlocked } from "./showcore.js";

const AUDIO_KEY = (id) => "csong:" + id;
const looksMp3 = (u) => (u[0] === 0x49 && u[1] === 0x44 && u[2] === 0x33) || (u[0] === 0xff && (u[1] & 0xe0) === 0xe0);
const MAX_LIBRARY = 50;
let tableReady = false;

async function ensureTable(env) {
  if (tableReady) return;
  try {
    await env.SHOWDB.prepare(
      "CREATE TABLE IF NOT EXISTS cohost_songs (id TEXT PRIMARY KEY, cohost TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, audio_key TEXT, audio_bytes INTEGER DEFAULT 0, duration_s REAL, audio_ready INTEGER DEFAULT 1, link_url TEXT, lineup_sub_id TEXT, created_ms INTEGER NOT NULL)"
    ).run();
  } catch (e) {}
  try { await env.SHOWDB.prepare("CREATE INDEX IF NOT EXISTS idx_cohost_songs_cohost ON cohost_songs(cohost, created_ms)").run(); } catch (e) {}
  tableReady = true;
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

async function waitingStatus(env, subId) {
  if (!subId) return null;
  const s = await env.SHOWDB.prepare("SELECT id,status FROM submissions WHERE id=?").bind(subId).first();
  if (!s) return null;
  if (s.status === "queued" || s.status === "locked") return s.status;
  return null;
}

function publicSong(row, waiting) {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    duration_s: row.duration_s || 0,
    created_ms: row.created_ms,
    in_lineup: !!waiting,
    lineup_status: waiting || null,
  };
}

async function listSongs(env, canWrite) {
  const rows = (await env.SHOWDB.prepare("SELECT * FROM cohost_songs WHERE cohost=? ORDER BY created_ms DESC").bind(MEG_REF).all()).results || [];
  const songs = [];
  for (const row of rows) {
    const waiting = await waitingStatus(env, row.lineup_sub_id);
    songs.push(publicSong(row, waiting));
  }
  return json({ ok: true, songs, can_write: !!canWrite, count: songs.length, max: MAX_LIBRARY });
}

async function readAudio(env, request) {
  let f;
  try { f = await request.formData(); } catch (e) { return { error: "Please try again." }; }
  const title = cleanText(f.get("title"), 80);
  if (!title) return { error: "Enter a song title." };
  const maxAudioMb = MAX_AUDIO / 1048576;
  let audio = null, audioName = "", audioMime = "", audioType = null, link = String(f.get("link") || "").trim();
  const file = f.get("audio");
  if (file && typeof file === "object" && file.size > 0) {
    if (file.size > MAX_AUDIO) return { error: `That song file is too big. The limit is ${maxAudioMb} MB.` };
    if (!allowAudio(file.name, file.type)) return { error: "Please upload a song as MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA." };
    audio = await file.arrayBuffer(); audioName = file.name || ""; audioMime = file.type || "";
  } else if (link) {
    const u = directLink(link);
    if (!u) return { error: "That link does not look right." };
    try {
      const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "user-agent": "DANNYREESE70-show/1.0" } });
      if (!r.ok) throw new Error("status " + r.status);
      const len = parseInt(r.headers.get("content-length") || "0", 10);
      if (len > MAX_AUDIO) return { error: `That file is over the ${maxAudioMb} MB limit.` };
      audio = await r.arrayBuffer();
      if (audio.byteLength > MAX_AUDIO) return { error: `That file is over the ${maxAudioMb} MB limit.` };
      audioName = u; audioMime = r.headers.get("content-type") || "";
      if (!allowAudio(audioName, audioMime)) return { error: "That link does not look like a supported song file (MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA)." };
    } catch (e) {
      return { error: "We could not download the song from that link. Use a direct file link (Dropbox or Google Drive share links work), or upload the file." };
    }
  } else {
    return { error: "Upload your song, or paste a direct link to the song file." };
  }
  const u8 = new Uint8Array(audio.slice(0, 24));
  audioType = sniffAudio(u8) || (allowAudio(audioName, audioMime) ? (audioMime || "application/octet-stream") : null);
  if (!audioType && !allowAudio(audioName, audioMime)) return { error: "Please upload a song as MP3, WAV, M4A, AAC, FLAC, OGG, OPUS, AIFF or WMA." };
  const info = looksMp3(new Uint8Array(audio.slice(0, 16))) ? parseMp3(audio) : null;
  const cd = parseFloat(f.get("duration") || "0");
  const dur = Math.max(info ? info.seconds : 0, cd > 0 && cd < 900 ? cd : 0);
  const playable = audioAlreadyPlayable(fileExt(audioName), audioType);
  if (dur && dur < 10) return { error: "Songs need to be at least 10 seconds long." };
  if (dur > MAX_SONG_S) return { error: `Songs can be up to ${Math.floor(MAX_SONG_S / 60)} minutes long.` };
  if (!dur && playable) return { error: "We could not read the length of that song. Please try another export, or a WAV or MP3." };
  const audioReady = playable && dur ? 1 : 0;
  return { title, audio, audioType, audioName, link: link || null, dur, audioReady };
}

async function addSong(env, request) {
  const n = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM cohost_songs WHERE cohost=?").bind(MEG_REF).first())?.n || 0;
  if (n >= MAX_LIBRARY) return json({ ok: false, error: `Your list can hold up to ${MAX_LIBRARY} songs. Remove one to add another.` }, 400);
  const got = await readAudio(env, request);
  if (got.error) return json({ ok: false, error: got.error }, 400);
  const artist = await cohostName(env);
  const id = rid(10);
  const key = AUDIO_KEY(id);
  await env.SHOWAUDIO.put(key, got.audio, { metadata: { type: got.audioType || "application/octet-stream" } });
  await env.SHOWDB.prepare(
    "INSERT INTO cohost_songs(id,cohost,title,artist,audio_key,audio_bytes,duration_s,audio_ready,link_url,created_ms) VALUES(?,?,?,?,?,?,?,?,?,?)"
  ).bind(id, MEG_REF, got.title, artist, key, got.audio.byteLength, got.dur || 0, got.audioReady, got.link, Date.now()).run();
  return json({ ok: true, song: publicSong({ id, title: got.title, artist, duration_s: got.dur || 0, created_ms: Date.now() }, null) });
}

async function removeSong(env, request) {
  let b = {};
  try { b = await request.json(); } catch (e) {}
  const id = String(b.id || "").trim();
  const row = await env.SHOWDB.prepare("SELECT * FROM cohost_songs WHERE id=? AND cohost=?").bind(id, MEG_REF).first();
  if (!row) return json({ ok: false, error: "That song is not on your list." }, 404);
  await env.SHOWDB.prepare("DELETE FROM cohost_songs WHERE id=?").bind(id).run();
  try { await env.SHOWAUDIO.delete(row.audio_key || AUDIO_KEY(id)); } catch (e) {}
  return json({ ok: true });
}

async function addToLineup(env, request) {
  let b = {};
  try { b = await request.json(); } catch (e) {}
  const id = String(b.id || "").trim();
  const row = await env.SHOWDB.prepare("SELECT * FROM cohost_songs WHERE id=? AND cohost=?").bind(id, MEG_REF).first();
  if (!row) return json({ ok: false, error: "That song is not on your list." }, 404);
  const waiting = await waitingStatus(env, row.lineup_sub_id);
  if (waiting) return json({ ok: false, error: "That song is already in the lineup.", in_lineup: true, song: publicSong(row, waiting) }, 409);
  const artist = await cohostName(env);
  const prof = await getProfile(env);
  const emails = (prof && Array.isArray(prof.perk_emails) && prof.perk_emails.length) ? prof.perk_emails : MEG_EMAILS;
  const email = String(emails[0] || MEG_EMAILS[0]).toLowerCase();
  if (await songIsBlocked(env, row.title, artist, email)) return json({ ok: false, error: "This song can't be added to the show." }, 400);
  const key = row.audio_key || AUDIO_KEY(row.id);
  const meta = await env.SHOWAUDIO.getWithMetadata(key, { type: "arrayBuffer" });
  const obj = meta && meta.value;
  if (!obj || obj.byteLength < 1000) return json({ ok: false, error: "The audio for that song is missing. Remove it and add it again." }, 400);
  const mime = (meta.metadata && meta.metadata.type) || "application/octet-stream";
  const subId = rid(10);
  const token = rid(16);
  const now = Date.now();
  const dur = Number(row.duration_s) || 0;
  const ready = row.audio_ready ? 1 : 0;
  await env.SHOWAUDIO.put("audio:" + subId, obj, { metadata: { type: mime } });
  await env.SHOWDB.prepare(
    "INSERT INTO submissions(id,created_ms,artist,email,title,genre,link_url,audio_bytes,duration_s,analysis,tier,status,token,rights_ms,ip_hash,photo_bytes,explicit,kind,video_bytes,video_ready,audio_ready) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    subId, now, artist, email, row.title, "cohost", row.link_url || null, obj.byteLength, dur, null,
    "free", "queued", token, now, "cohost", 0, 0, "main", 0, 0, ready
  ).run();
  await env.SHOWDB.prepare("UPDATE cohost_songs SET lineup_sub_id=? WHERE id=?").bind(subId, row.id).run();
  try { await ensureShow(env, now); } catch (e) {}
  return json({ ok: true, in_lineup: true, sub_id: subId, song: publicSong({ ...row, artist, lineup_sub_id: subId }, "queued") });
}

export async function handleCohostSongs(env, request, parts, session) {
  await ensureTable(env);
  const isDesk = session.role === "cohost" || session.role === "view_meg";
  if (!isDesk && session.role !== "host") return forbidden();
  const canWrite = session.role === "cohost";
  const action = parts[2] || "";

  if (request.method === "GET" && !action) return await listSongs(env, canWrite);

  if (request.method === "POST" && !action) {
    if (!canWrite) return json({ ok: false, error: "View only — changes are not saved.", view: true, saved: false }, 403);
    return await addSong(env, request);
  }
  if (action === "remove" && request.method === "POST") {
    if (!canWrite) return json({ ok: false, error: "View only — changes are not saved.", view: true, saved: false }, 403);
    return await removeSong(env, request);
  }
  if (action === "lineup" && request.method === "POST") {
    if (!canWrite) return json({ ok: false, error: "View only — changes are not saved.", view: true, saved: false }, 403);
    return await addToLineup(env, request);
  }
  return json({ ok: false, error: "Unknown" }, 404);
}
