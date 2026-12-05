import { SEG, TIERS, COACH, cfg, setSetting, getSetting, ctParts, dateKey, startFor, endFor, addDays, cleanSpoken, announceText, INTRO_VARIANTS, FINAL_VARIANTS, hashInt, fmtClock, fmtTime, rid, DANNY } from "./showcfg.js";
import { sendMail, mailPaid, mailReminder, mailResults, mailConfirm, mailOnAir, mailSaleToDanny, wrap, textToHtml } from "./showmail.js";
import { sendUnpaidSponsorReminders } from "./sponsorremind.js";
import { orderPaid } from "./showsq.js";
import { buildReport } from "./showcoach.js";
import { settleSponsor, endExpiredSponsors } from "./sponsors.js";
import { staffEnabled, getProfile } from "./staff.js";

const ORDER_SQL = "ORDER BY CASE kind WHEN 'rerun' THEN 2 WHEN 'extra' THEN 1 ELSE 0 END, CASE tier WHEN 'super' THEN 0 WHEN 'cut' THEN 1 ELSE 2 END, COALESCE(paid_ms, created_ms), created_ms";
// Spread one artist's songs through the lineup. Input must already be in ORDER_SQL order. Priority groups stay intact
// (super, then cut, then free, then extras; reruns after every new submission, before host fillers). Inside a group go round-robin by artist (earliest submitter first, each artist's songs in submit order),
// and never put the same artist back to back when avoidable, including across a group boundary.
const normArtist = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
export function artistKey(r) {
  if (r && r.artist_key) return r.artist_key;
  const a = normArtist(r && r.artist);
  if (a) return a;
  const e = normArtist(r && r.email);
  if (e) return "e:" + hashInt(e).toString(36);
  return "~" + String((r && (r.id || r.sub_id)) || "");
}
// Reorder so the same artist is not back-to-back when another artist is available. If only one artist is left, leave the order (layout may insert a host track).
export function spaceArtists(list, prior) {
  const rest = (list || []).slice();
  if (!rest.length) return rest;
  const out = [];
  let last = prior ? artistKey(prior) : null;
  while (rest.length) {
    let i = 0;
    if (last) {
      const j = rest.findIndex((s) => artistKey(s) !== last);
      if (j >= 0) i = j;
    }
    out.push(rest.splice(i, 1)[0]);
    last = artistKey(out[out.length - 1]);
  }
  return out;
}
export const NEW_SUB_INSERT_AFTER = 0; // a new submission plays next, right after the song that is on the air (at most one slot later to avoid the same artist back-to-back).
export const MAX_LINEUP_ITEMS = 400;
export function rotateAfter(order, lastSubId) {
  const list = (order || []).slice();
  if (!lastSubId || !list.length) return list;
  const i = list.findIndex((s) => s.id === lastSubId);
  if (i < 0) return list;
  return list.slice(i + 1).concat(list.slice(0, i + 1));
}
export function insertNewSongs(cycle, newSongs, after = NEW_SUB_INSERT_AFTER, prior = null) {
  const out = (cycle || []).slice();
  const neu = newSongs || [];
  if (!neu.length) return out;
  if (!out.length) return neu.slice();
  let pos = Math.min(Math.max(0, after), out.length);
  const priorKey = prior ? artistKey(prior) : null;
  for (const s of neu) {
    let p = pos;
    const key = artistKey(s);
    const prev = p > 0 ? artistKey(out[p - 1]) : priorKey;
    // Same-artist spacing may delay a new song by at most one slot.
    if (prev && key === prev && p < out.length) p = pos + 1;
    out.splice(p, 0, s);
    pos = p + 1;
  }
  return out;
}
export function expandLoop(cycle, n) {
  if (!cycle || !cycle.length || n <= 0) return [];
  const out = [];
  for (let i = 0; i < n; i++) out.push(cycle[i % cycle.length]);
  return out;
}
export const MAX_PLAYS_PER_NIGHT = 2; // original play plus one replay
export function playCounts(items) {
  const n = new Map();
  for (const it of items || []) {
    if (!it || it.filler || !it.sub_id) continue;
    n.set(it.sub_id, (n.get(it.sub_id) || 0) + 1);
  }
  return n;
}
// Upcoming official plays: remaining first plays, then due official replays (first play + one replay).
// New songs play next after the current song. After that official cycle, layoutLineup loops the lineup to midnight.
export function buildNightPlays(established, newSongs, counts, maxPlays = MAX_PLAYS_PER_NIGHT, prior = null) {
  const seenFirst = new Set();
  const dueFirst = [];
  for (const s of [...(newSongs || []), ...(established || [])]) {
    if (!s || seenFirst.has(s.id) || (counts.get(s.id) || 0) !== 0) continue;
    dueFirst.push(s); seenFirst.add(s.id);
  }
  const dueReplay = (established || []).filter((s) => {
    const n = counts.get(s.id) || 0;
    return n >= 1 && n < maxPlays;
  });
  const newIds = new Set((newSongs || []).map((s) => s.id));
  const leftoverFirst = spaceArtists(dueFirst.filter((s) => !newIds.has(s.id)), prior);
  const newDue = dueFirst.filter((s) => newIds.has(s.id));
  const after = leftoverFirst.length ? NEW_SUB_INSERT_AFTER : 0;
  const firstBlock = insertNewSongs(leftoverFirst, newDue, after, prior);
  if (!firstBlock.length) return spaceArtists(dueReplay, prior);
  const mid = spaceArtists(dueReplay, firstBlock[firstBlock.length - 1]);
  const tailPrior = mid.length ? mid[mid.length - 1] : firstBlock[firstBlock.length - 1];
  const tail = spaceArtists(firstBlock, tailPrior);
  return firstBlock.concat(mid, tail);
}
export function uniqueFirstSubs(items, startMs = 0, upTo = null) {
  const seen = new Set();
  const out = [];
  for (const it of items || []) {
    if (!it || it.filler || !it.sub_id) continue;
    if (upTo !== null && startMs + it.r_off > upTo) continue;
    if (seen.has(it.sub_id)) continue;
    seen.add(it.sub_id);
    out.push(it);
  }
  return out;
}
export const VOTE_SLACK_MS = 1500;
// The lineup item currently open for votes (this play of the song, including replays).
export function votableItem(items, startMs, now, subId) {
  if (!items || !subId) return null;
  for (const x of items) {
    if (!x || x.sub_id !== subId) continue;
    const open0 = startMs + (Number(x.s_off) || 0);
    const open1 = open0 + (Number(x.dur_ms) || 0) + VOTE_SLACK_MS;
    if (now >= open0 && now <= open1) return x;
  }
  return null;
}
export function playVoteKey(subId, aOff) { return String(subId || "") + "@" + String(Number(aOff) || 0); }

let votesSchemaReady = false;
let onairSchemaReady = false;
export async function ensureOnAirSchema(env) {
  if (onairSchemaReady) return;
  try {
    const cols = (await env.SHOWDB.prepare("PRAGMA table_info(submissions)").all()).results || [];
    if (!cols.length) return;
    if (!cols.some((col) => col.name === "onair_sent")) {
      await env.SHOWDB.prepare("ALTER TABLE submissions ADD COLUMN onair_sent INTEGER DEFAULT 0").run();
    }
    onairSchemaReady = true;
  } catch (e) {}
}
export async function ensureVotesSchema(env) {
  if (votesSchemaReady) return;
  let cols = [];
  try { cols = (await env.SHOWDB.prepare("PRAGMA table_info(votes)").all()).results || []; } catch (e) { return; }
  if (!cols.length) { votesSchemaReady = true; return; }
  const hasOff = cols.some((c) => c.name === "a_off");
  if (!hasOff) {
    await env.SHOWDB.prepare(`CREATE TABLE IF NOT EXISTS votes_v2 (
      show_id TEXT NOT NULL, sub_id TEXT NOT NULL, voter TEXT NOT NULL, score INTEGER NOT NULL, ts INTEGER NOT NULL,
      a_off INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (show_id, sub_id, voter, a_off)
    )`).run();
    await env.SHOWDB.prepare("INSERT OR IGNORE INTO votes_v2 (show_id, sub_id, voter, score, ts, a_off) SELECT show_id, sub_id, voter, score, ts, 0 FROM votes").run();
    await env.SHOWDB.prepare("DROP TABLE votes").run();
    await env.SHOWDB.prepare("ALTER TABLE votes_v2 RENAME TO votes").run();
  }
  const pending = await env.SHOWDB.prepare("SELECT 1 x FROM votes WHERE a_off=0 LIMIT 1").first();
  if (pending) {
    const shows = (await env.SHOWDB.prepare("SELECT id, lineup FROM shows WHERE status IN ('locked','done') ORDER BY start_ms DESC LIMIT 14").all()).results || [];
    const stmts = [];
    for (const sh of shows) {
      let items = [];
      try { items = JSON.parse(sh.lineup).items || []; } catch (e) { continue; }
      const first = new Map();
      for (const it of items) {
        if (!it || it.filler || !it.sub_id || first.has(it.sub_id)) continue;
        first.set(it.sub_id, Number(it.a_off) || 0);
      }
      for (const [subId, aOff] of first) {
        if (!aOff) continue;
        stmts.push(env.SHOWDB.prepare("UPDATE votes SET a_off=? WHERE show_id=? AND sub_id=? AND a_off=0").bind(aOff, sh.id, subId));
      }
    }
    for (let i = 0; i < stmts.length; i += 25) await env.SHOWDB.batch(stmts.slice(i, i + 25));
  }
  votesSchemaReady = true;
}
const groupRank = (r) => (r.kind === "rerun" ? 4 : r.kind === "extra" ? 3 : r.tier === "super" ? 0 : r.tier === "cut" ? 1 : 2);
export const normSongTitle = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
export async function songIsBlocked(env, title, artist, email) {
  const nt = normSongTitle(title);
  if (!nt) return false;
  const em = String(email || "").trim().toLowerCase();
  const ak = artistKey({ artist });
  const rows = (await env.SHOWDB.prepare("SELECT title, artist, email FROM submissions WHERE status='blocked'").all()).results || [];
  return rows.some((r) => normSongTitle(r.title) === nt && (String(r.email || "").trim().toLowerCase() === em || artistKey(r) === ak));
}
export function spreadByArtist(rows, prior = []) {
  const groups = new Map();
  rows.forEach((r, i) => { const g = groupRank(r); if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ r, i }); });
  const out = []; let lastKey = prior.length ? artistKey(prior[prior.length - 1]) : null;
  for (const g of [...groups.keys()].sort((a, b) => a - b)) {
    const byArtist = new Map();
    for (const { r, i } of groups.get(g)) { const k = artistKey(r); if (!byArtist.has(k)) byArtist.set(k, { k, first: i, songs: [] }); byArtist.get(k).songs.push(r); }
    const arts = [...byArtist.values()].sort((a, b) => a.first - b.first);
    const placedN = new Map(arts.map((a) => [a.k, 0]));
    let left = groups.get(g).length;
    while (left > 0) {
      const live = arts.filter((a) => placedN.get(a.k) < a.songs.length);
      // Most songs still left first, so one artist is not left in a clump at the end.
      // Never the same artist twice in a row when another artist still has a song. Ties keep earliest submitter first.
      const remain = (a) => a.songs.length - placedN.get(a.k);
      live.sort((a, b) => remain(b) - remain(a) || a.first - b.first);
      const pick = live.find((a) => a.k !== lastKey) || live[0];
      out.push(pick.songs[placedN.get(pick.k)]); placedN.set(pick.k, placedN.get(pick.k) + 1); lastKey = pick.k; left--;
    }
  }
  return out;
}
export const clipHash = (sub, first) => hashInt(announceText(sub, first)).toString(36);

export const SPOT_EVERY = 5;
export const DEFAULT_STAFF_SPOT = "This part of the show is brought to you by Meg Sable.";
export function announceWithSpot(wording, artist, title, explicit) {
  const w = String(wording || "").replace(/\s+/g, " ").trim();
  if (!w) return "";
  const a = cleanSpoken(artist) || "our next artist";
  const t = cleanSpoken(title) || "this one";
  const exp = explicit ? "Heads up, explicit lyrics. " : "";
  const lead = /[.!?]$/.test(w) ? w : w + ".";
  return `${lead} ${exp}Here's ${a} with ${t}.`.slice(0, 220);
}
export async function staffSpotWording(env) {
  if (!staffEnabled(env)) return "";
  try {
    const p = await getProfile(env);
    if (!p || p.enabled === false) return "";
    const w = String(p.spot_wording || "").replace(/\s+/g, " ").trim();
    return w || DEFAULT_STAFF_SPOT;
  } catch (e) {
    return "";
  }
}


const durOf = (s) => Math.max(10000, Math.round((s.duration_s || 180) * 1000));
const isPaid = (s) => s.kind === "extra" || s.tier === "super" || s.tier === "cut";
export const FILLER_LOOKAHEAD = 60 * 60000;
export const fillerAnnounce = (f, i) => [
  `Here's a song from your host, ${cleanSpoken(f.artist)}, called ${cleanSpoken(f.title)}. Want yours on the show? Submit it at liveonairradiomusicreview.com/submit.`,
  `This one's from your host, ${cleanSpoken(f.artist)}, ${cleanSpoken(f.title)}. Got a song of your own? Get it played live at liveonairradiomusicreview.com/submit.`,
  `Keep it rolling with ${cleanSpoken(f.artist)} and ${cleanSpoken(f.title)}. Your song could be next. Submit it now at liveonairradiomusicreview.com/submit.`,
][i % 3];
// Lay out songs after any "fixed" items (already on air or about to be). New submissions always get placed at least once
// (the show can run past closing time until those first plays are done). Each song then gets one official replay.
// After that, tonight's lineup loops from the top until closing. Host tracks only if there are no submissions tonight.
export function layoutLineup(fixed, cand, t0, capMs, showId, fillers = [], rel = 0, seed = 0, spotWording = "", opts = {}) {
  const iv = hashInt(showId) % INTRO_VARIANTS.length, fv = hashInt(showId + "f") % FINAL_VARIANTS.length;
  const items = fixed.slice(); let t = t0; const placed = [];
  const maxItems = opts.maxItems || MAX_LINEUP_ITEMS;
  const noHostFill = !!opts.noHostFill;
  const stopLoopsAtCap = !!opts.stopLoopsAtCap;
  const put = (o) => { items.push({ ...o, a_off: t, s_off: t + SEG.announce, r_off: t + SEG.announce + o.dur_ms + SEG.pad }); t += SEG.announce + o.dur_ms + SEG.pad + SEG.result; };
  let n = items.filter((i) => i.filler).length + seed;
  let lastFiller = "";
  for (const it of items) if (it.filler) lastFiller = it.media_id || String(it.sub_id || "").split("~")[0];
  const putFiller = () => {
    if (noHostFill || !fillers.length || items.length >= maxItems) return false;
    let f = fillers[n % fillers.length]; if (fillers.length > 1 && f.id === lastFiller) { n++; f = fillers[n % fillers.length]; }
    const dur = Math.round(f.duration_s * 1000);
    if (t + SEG.announce + dur + SEG.pad + SEG.result + SEG.final > capMs) return false;
    let text = fillerAnnounce(f, n);
    let clipId = `${f.id}-${n % 3}`;
    let spotted = false;
    if (spotWording && (items.length + 1) % SPOT_EVERY === 0) {
      text = announceWithSpot(spotWording, f.artist, f.title, false);
      clipId = `${f.id}-s-${n % 3}`;
      spotted = true;
    }
    put({ filler: true, media_id: f.id, clip_id: clipId, extra: false, sub_id: `${f.id}~${n}`, artist: f.artist, title: f.title, tier: "free", explicit: false, photo: !!f.photo_bytes, dur_ms: dur, announce: text, clip_h: hashInt(text).toString(36), spot: spotted });
    lastFiller = f.id; n++;
    return true;
  };
  const leadFillers = opts.leadFillers || 0;
  if (!noHostFill && leadFillers > 0) {
    for (let i = 0; i < leadFillers; i++) if (!putFiller()) break;
  }
  const putSub = (s, first) => {
    const dur = durOf(s);
    if (t + SEG.announce + dur + SEG.pad + SEG.result + SEG.final > capMs) return false;
    let text = announceText(s, first);
    let spotted = false;
    if (spotWording && (items.length + 1) % SPOT_EVERY === 0) {
      text = announceWithSpot(spotWording, s.artist, s.title, !!s.explicit);
      spotted = true;
    }
    put({ extra: s.kind === "extra", sub_id: s.id, artist: s.artist, title: s.title, tier: s.tier, explicit: !!s.explicit, photo: !!s.photo_bytes, video: !!s.video_ready, dur_ms: dur, announce: text, clip_h: hashInt(text).toString(36), spot: spotted, artist_key: artistKey(s) });
    placed.push(s.id);
    return true;
  };
  for (const s of cand) {
    if (s.audio_ready === 0 || s.audio_ready === "0") continue;
    const dur = durOf(s);
    if (items.length >= maxItems) break;
    const already = placed.includes(s.id) || fixed.some((i) => !i.filler && i.sub_id === s.id);
    if (stopLoopsAtCap && already && t + SEG.announce + dur + SEG.pad + SEG.result + SEG.final > capMs) break;
    if (!putSub(s, !already)) break;
  }
  const cycle = (opts.loopCycle || []).filter((s) => s && s.audio_ready !== 0 && s.audio_ready !== "0");
  const hasSubs = cycle.length || items.some((i) => !i.filler && i.sub_id) || placed.length;
  if (hasSubs && cycle.length) {
    const horizon = capMs - SEG.final;
    let i = 0;
    while (t < horizon && items.length < maxItems) {
      const s = cycle[i % cycle.length];
      i++;
      if (!putSub(s, false)) break;
    }
  } else if (fillers.length && !noHostFill) {
    const horizon = opts.fillToCap ? (capMs - SEG.final) : Math.min(capMs - SEG.final, rel + FILLER_LOOKAHEAD);
    while (t < horizon && items.length < maxItems) {
      if (!putFiller()) break;
    }
  }
  return { items, placed, intro_v: iv, intro_text: INTRO_VARIANTS[iv], final_v: fv, final_off: t, dur_ms: t + SEG.final };
}
const FIXED_MARGIN = 60000, GAP_MIN = 45000;
const getFillers = async (env) => (await env.SHOWDB.prepare("SELECT * FROM filler WHERE active=1 ORDER BY id").all()).results || [];
export function capFor(c, row, L) {
  if (String(row.id).startsWith("o")) return L.cap_ms || c.test_len_min * 60000;
  const [y, m, d] = row.id.split("-").map(Number); return Math.max(30 * 60000, endFor(c, y, m, d) - row.start_ms);
}

export async function lockShow(env, id, startMs, c, capMs) {
  const ready = (s) => s && s.audio_ready !== 0 && s.audio_ready !== "0";
  const cand0 = spreadByArtist((await env.SHOWDB.prepare(`SELECT * FROM submissions WHERE status='queued' ${ORDER_SQL} LIMIT 300`).all()).results || []).filter(ready).slice(0, 100);
  const fillers = await getFillers(env);
  const cand = buildNightPlays(cand0, [], new Map());
  const lay = layoutLineup([], cand, SEG.intro, capMs, id, fillers, 0, 0, await staffSpotWording(env), { stopLoopsAtCap: true, fillToCap: true, maxItems: MAX_LINEUP_ITEMS, loopCycle: cand0 });
  if (!lay.items.length) return null;
  const { placed, ...tl } = lay; tl.cap_ms = capMs;
  const r = await env.SHOWDB.prepare("INSERT OR IGNORE INTO shows(id,start_ms,lock_ms,dur_ms,lineup,status,created_ms) VALUES(?,?,?,?,?,'locked',?)").bind(id, startMs, Date.now(), tl.dur_ms, JSON.stringify(tl), Date.now()).run();
  if (r.meta && r.meta.changes === 1 && placed.length) await env.SHOWDB.batch([...new Set(placed)].map((sid) => env.SHOWDB.prepare("UPDATE submissions SET status='locked', show_id=? WHERE id=? AND status='queued'").bind(id, sid)));
  return id;
}
// Re-flow the not-yet-started part of a show: each submission gets a first play plus one official replay.
// New songs play next after the current song, then get their official replay later. After the official cycle,
// the lineup loops from the top until closing. Host songs only if there are no submissions tonight.
export async function reflow(env, row, c, now = Date.now()) {
  const L = JSON.parse(row.lineup); const rel = now - row.start_ms;
  const capMs = capFor(c, row, L);
  if (rel >= L.final_off && now >= row.start_ms + capMs) return false;
  const started = rel >= 0;
  const fixed = started ? L.items.filter((it) => it.a_off < rel + FIXED_MARGIN) : [];
  const fixedIds = new Set(fixed.map((i) => i.sub_id + "@" + i.a_off));
  const mutIds = L.items.filter((i) => !fixedIds.has(i.sub_id + "@" + i.a_off) && !i.filler).map((i) => i.sub_id);
  // After closing time (midnight) only Super / Cut songs may still join the run-over; everyone else goes to the next day's show.
  const pastEnd = now >= row.start_ms + capMs;
  const cutoff = pastEnd ? " AND tier IN ('super','cut') AND kind='main'" : "";
  const rows = (await env.SHOWDB.prepare(`SELECT * FROM submissions WHERE (status='queued'${cutoff}) OR (status IN ('locked','played') AND show_id=?) ${ORDER_SQL} LIMIT 300`).bind(row.id).all()).results || [];
  const ready = (s) => s && s.audio_ready !== 0 && s.audio_ready !== "0";
  const byId = new Map(rows.map((r) => [r.id, r]));
  const established = [];
  const seen = new Set();
  for (const it of L.items) {
    if (it.filler || seen.has(it.sub_id)) continue;
    const s = byId.get(it.sub_id);
    if (ready(s)) { established.push(s); seen.add(it.sub_id); }
  }
  for (const s of rows) {
    if (seen.has(s.id) || !ready(s)) continue;
    if (s.status !== "queued" && s.show_id === row.id) { established.push(s); seen.add(s.id); }
  }
  const newSongs = rows.filter((s) => !seen.has(s.id) && ready(s));
  const lastSub = [...fixed].reverse().find((i) => !i.filler && i.sub_id);
  const rotated = rotateAfter(established, lastSub && lastSub.sub_id);
  const counts = playCounts(fixed);
  const cand = buildNightPlays(rotated, newSongs, counts, MAX_PLAYS_PER_NIGHT, lastSub);
  const fillers = await getFillers(env);
  const lastIdx = lastSub ? established.findIndex((s) => s.id === lastSub.sub_id) : -1;
  const loopCycle = insertNewSongs(established, newSongs, lastIdx >= 0 ? lastIdx + 1 : 0, lastSub);
  let t0;
  if (!started) t0 = SEG.intro;
  else { const last = fixed.length ? fixed[fixed.length - 1] : null; t0 = Math.max(last ? last.r_off + SEG.result : SEG.intro, rel + GAP_MIN); }
  const lay = layoutLineup(fixed, cand, t0, capMs, row.id, fillers, Math.max(0, rel), 0, await staffSpotWording(env), { stopLoopsAtCap: true, fillToCap: true, leadFillers: 0, maxItems: MAX_LINEUP_ITEMS, loopCycle });
  const { placed, ...tl } = lay; tl.cap_ms = L.cap_ms;
  if (!lay.items.length) return false;
  if (!placed.length && !mutIds.length && lay.items.length === fixed.length) {
    // nothing new to play: end the show where the fixed items end
    tl.final_off = fixed.length ? fixed[fixed.length - 1].r_off + SEG.result : L.final_off; tl.dur_ms = tl.final_off + SEG.final;
  }
  const next = JSON.stringify(tl);
  if (next === row.lineup) return false;
  const r = await env.SHOWDB.prepare("UPDATE shows SET lineup=?, dur_ms=? WHERE id=? AND lineup=? AND status='locked'").bind(next, tl.dur_ms, row.id, row.lineup).run();
  if (!(r.meta && r.meta.changes === 1)) return false;
  const nowIds = new Set(lay.items.map((i) => i.sub_id));
  const stmts = [];
  for (const sid of new Set(placed)) stmts.push(env.SHOWDB.prepare("UPDATE submissions SET status='locked', show_id=? WHERE id=? AND status IN ('queued','locked')").bind(row.id, sid));
  for (const sid of mutIds) if (!nowIds.has(sid)) stmts.push(env.SHOWDB.prepare("UPDATE submissions SET status=CASE WHEN status='locked' THEN 'queued' ELSE status END, show_id=NULL WHERE id=? AND show_id=?").bind(sid, row.id));
  if (stmts.length) await env.SHOWDB.batch(stmts);
  return true;
}
export async function rebuildLineup(env, showId) {
  const row = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(showId).first();
  if (row) await reflow(env, row, await cfg(env));
}

export async function ensureShow(env, now = Date.now(), c = null) {
  c = c || (await cfg(env));
  if (!c.enabled) return;
  const lockMs = c.lock_min * 60e3;
  const today = ctParts(now);
  for (const off of [-1, 0, 1]) {
    const d = addDays(today, off); const id = dateKey(d); const S = startFor(c.show_time, d.y, d.m, d.d), END = endFor(c, d.y, d.m, d.d);
    const row = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(id).first();
    if (row) {
      if (row.status === "locked" && row.start_ms > now && S > now && row.start_ms !== S) { await env.SHOWDB.prepare("UPDATE shows SET start_ms=? WHERE id=?").bind(S, id).run(); row.start_ms = S; }
      if (row.status === "locked") {
        let L = {}; try { L = JSON.parse(row.lineup); } catch (e) {}
        if (now < row.start_ms + capFor(c, row, L)) await reflow(env, row, c, now);
      }
      continue;
    }
    // Create the day's show from the lineup-posting time until shortly before closing time (a late start if enabled mid-day).
    if (now >= S - lockMs && now < END - 10 * 60e3) {
      const start = S > now + 30000 ? S : now + 30000;
      await lockShow(env, id, start, c, END - start);
    }
  }
  if (c.override_ms && now >= c.override_ms - lockMs && now < c.override_ms + 5 * 60e3) {
    const id = "o" + c.override_ms;
    const row = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(id).first();
    if (!row) await lockShow(env, id, c.override_ms, c, c.test_len_min * 60000);
    else if (row.status === "locked") {
      let L = {}; try { L = JSON.parse(row.lineup); } catch (e) {}
      if (now < row.start_ms + capFor(c, row, L)) await reflow(env, row, c, now);
    }
  } else if (c.override_ms && now > c.override_ms + 10 * 60e3) await setSetting(env, "override_ms", 0);
}
export function nextScheduled(c, now) {
  const today = ctParts(now); const cand = [];
  for (let off = 0; off < 3; off++) { const d = addDays(today, off); cand.push(startFor(c.show_time, d.y, d.m, d.d)); }
  if (c.override_ms) cand.push(c.override_ms);
  return cand.filter((x) => x > now).sort((a, b) => a - b)[0] || null;
}

export const HOUSE_AUTO_VOTER = "house-auto";
export const HOUSE_AUTO_SCORE = 8;
export const HOUSE_AUTO_LEAD_MS = 15000;

// When a submitted song reaches 15 seconds left (or has already ended) with no votes,
// add one 8/10 vote tagged voter='house-auto'. Idempotent: at most one per song per show.
// Skips fillers. Safe to call from tick, live state, and finalize.
export function houseAutoDue(it, startMs, now) {
  if (!it || it.filler || !it.sub_id) return false;
  const songStart = startMs + (it.s_off || 0);
  const songEnd = songStart + (it.dur_ms || 0);
  return now >= songStart && now >= songEnd - HOUSE_AUTO_LEAD_MS;
}

export async function ensureHouseAutoVotes(env, showRow, lineup, now = Date.now()) {
  if (!showRow || !showRow.id || !lineup || !Array.isArray(lineup.items)) return 0;
  const due = [];
  const seen = new Set();
  for (const it of lineup.items) {
    if (!houseAutoDue(it, showRow.start_ms, now)) continue;
    if (seen.has(it.sub_id)) continue;
    seen.add(it.sub_id);
    due.push(it.sub_id);
  }
  if (!due.length) return 0;
  const ph = due.map(() => "?").join(",");
  const have = (await env.SHOWDB.prepare(`SELECT sub_id, COUNT(*) n FROM votes WHERE show_id=? AND sub_id IN (${ph}) GROUP BY sub_id`).bind(showRow.id, ...due).all()).results || [];
  const counted = new Set(have.filter((r) => r.n > 0).map((r) => r.sub_id));
  let n = 0;
  for (const subId of due) {
    if (counted.has(subId)) continue;
    const r = await env.SHOWDB.prepare("INSERT INTO votes(show_id,sub_id,voter,score,ts) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM votes WHERE show_id=? AND sub_id=?)").bind(showRow.id, subId, HOUSE_AUTO_VOTER, HOUSE_AUTO_SCORE, now, showRow.id, subId).run();
    if (r.meta && r.meta.changes === 1) n++;
  }
  return n;
}

export async function applyHouseAutoVotes(env, now = Date.now()) {
  const rows = (await env.SHOWDB.prepare("SELECT * FROM shows WHERE status='locked' AND start_ms<=?").bind(now).all()).results || [];
  let n = 0;
  for (const row of rows) {
    let L;
    try { L = JSON.parse(row.lineup); } catch (e) { continue; }
    try { n += await ensureHouseAutoVotes(env, row, L, now); } catch (e) {}
  }
  return n;
}

// First-play a_off for each submission (the slot whose votes count toward the Top 5).
export function firstPlayOff(items) {
  const m = new Map();
  for (const it of items || []) {
    if (!it || it.filler || !it.sub_id) continue;
    if (!m.has(it.sub_id)) m.set(it.sub_id, Number(it.a_off) || 0);
  }
  return m;
}
// Legacy first-play votes used a_off=0 before the per-play key; those still count as first-play.
export function isFirstPlayVote(vote, firstOff) {
  const off = Number(vote && vote.a_off) || 0;
  const first = firstOff && firstOff.get(vote && vote.sub_id);
  if (first == null) return off === 0;
  return off === 0 || off === first;
}
export function isReplayItem(items, it) {
  if (!it || it.filler || !it.sub_id) return false;
  const first = firstPlayOff(items).get(it.sub_id);
  if (first == null) return false;
  return (Number(it.a_off) || 0) !== first;
}

export async function computeResults(env, showRow, lineup, upTo = null) {
  const rows = (await env.SHOWDB.prepare("SELECT sub_id, a_off, score FROM votes WHERE show_id=?").bind(showRow.id).all()).results || [];
  const firstOff = firstPlayOff(lineup && lineup.items);
  const m = {};
  for (const r of rows) {
    // Submission Top 5: first-play votes only. Host-track (filler) votes stay in that song's tally only.
    if (firstOff.has(r.sub_id) ? !isFirstPlayVote(r, firstOff) : false) continue;
    const s = parseInt(r.score, 10);
    if (!(s >= 1 && s <= 10)) continue;
    const cur = m[r.sub_id] || { n: 0, sum: 0, hist: new Array(10).fill(0) };
    cur.n++; cur.sum += s; cur.hist[s - 1] += 1;
    m[r.sub_id] = cur;
  }
  const tally = {};
  for (const it of (lineup.items || [])) {
    const cur = m[it.sub_id];
    tally[it.sub_id] = cur ? { n: cur.n, avg: cur.sum / cur.n, hist: cur.hist } : { n: 0, avg: 0, hist: new Array(10).fill(0) };
  }
  const real = uniqueFirstSubs(lineup.items, showRow.start_ms, upTo);
  const ranked = real.map((it) => ({ sub_id: it.sub_id, artist: it.artist, title: it.title, n: tally[it.sub_id].n, avg: tally[it.sub_id].avg || 0 }))
    .sort((a, b) => (b.n > 0) - (a.n > 0) || b.avg - a.avg || b.n - a.n);
  ranked.forEach((r, i) => { r.rank = i + 1; });
  const winner = ranked.find((r) => r.n > 0) || null;
  return { tally, ranking: ranked, winner };
}

export async function finalizeShows(env, now = Date.now()) {
  const rows = (await env.SHOWDB.prepare("SELECT * FROM shows WHERE status='locked' AND start_ms+dur_ms+3000 < ?").bind(now).all()).results || [];
  for (const row of rows) {
    const lineup = JSON.parse(row.lineup);
    try { await ensureHouseAutoVotes(env, row, lineup, now); } catch (e) {}
    const res = await computeResults(env, row, lineup);
    const out = { ranking: res.ranking, winner: res.winner, tally: res.tally };
    const claim = await env.SHOWDB.prepare("UPDATE shows SET status='done', results=? WHERE id=? AND status='locked'").bind(JSON.stringify(out), row.id).run();
    if (!(claim.meta && claim.meta.changes === 1)) continue;
    for (const r of res.ranking) await env.SHOWDB.prepare("UPDATE submissions SET status='played', avg_score=?, vote_count=?, rank=? WHERE id=?").bind(r.avg, r.n, r.rank, r.sub_id).run();
  }
}
export async function sendReminders(env) {
  const rows = (await env.SHOWDB.prepare("SELECT s.*, sh.start_ms AS sh_start, sh.lineup AS sh_lineup FROM submissions s JOIN shows sh ON sh.id=s.show_id WHERE s.status='locked' AND s.reminded=0 AND sh.status='locked' LIMIT 20").all()).results || [];
  for (const s of rows) {
    const c = await env.SHOWDB.prepare("UPDATE submissions SET reminded=1 WHERE id=? AND reminded=0").bind(s.id).run();
    if (!(c.meta && c.meta.changes === 1)) continue;
    const L = JSON.parse(s.sh_lineup); const real = uniqueFirstSubs(L.items); const pos = real.findIndex((i) => i.sub_id === s.id) + 1;
    await mailReminder(env, s, { start_ms: s.sh_start }, pos || 1, real.length);
  }
}
export async function sendResultMails(env) {
  const rows = (await env.SHOWDB.prepare("SELECT * FROM shows WHERE status='done' AND results_sent=0").all()).results || [];
  for (const row of rows) {
    const c = await env.SHOWDB.prepare("UPDATE shows SET results_sent=1 WHERE id=? AND results_sent=0").bind(row.id).run();
    if (!(c.meta && c.meta.changes === 1)) continue;
    const res = JSON.parse(row.results);
    for (const r of res.ranking) {
      const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(r.sub_id).first();
      if (s && !s.results_sent) { await mailResults(env, s, { avg: r.avg, n: r.n, rank: r.rank, total: res.ranking.length, winner: res.winner ? `${res.winner.title} by ${res.winner.artist}` : "" }); await env.SHOWDB.prepare("UPDATE submissions SET results_sent=1 WHERE id=?").bind(s.id).run(); }
    }
  }
}

// ---- payments ----
export async function settleOrder(env, orderRow, sqPaymentId, ctx) {
  const now = Date.now();
  const claim = await env.SHOWDB.prepare("UPDATE orders SET status='paid', paid_ms=?, sq_payment_id=? WHERE id=? AND status='pending'").bind(now, sqPaymentId || "", orderRow.id).run();
  if (!(claim.meta && claim.meta.changes === 1)) return { already: true };
  if (orderRow.kind === "sponsor") {
    const job = (async () => { await settleSponsor(env, orderRow, now); })();
    if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
    return { settled: true };
  }
  if (orderRow.kind === "tip") {
    const job = (async () => { await mailSaleToDanny(env, "Tip the Hosts", orderRow.name || orderRow.email || "A listener", orderRow.cents); })();
    if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
    return { settled: true };
  }
  const c = await cfg(env);
  const label = fmtClock(c.show_time);
  if (orderRow.kind === "tier" || orderRow.product === "bundle") {
    const tier = orderRow.kind === "tier" ? orderRow.product : "super";
    if (orderRow.sub_id) {
      await env.SHOWDB.prepare("UPDATE submissions SET tier=?, paid_cents=paid_cents+?, paid_ms=? WHERE id=? AND status IN ('queued','locked','played')").bind(tier, orderRow.cents, now, orderRow.sub_id).run();
      await ensureShow(env, now, c);
      if (orderRow.kind === "tier") { const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(orderRow.sub_id).first(); if (s) await mailPaid(env, s, label, slotText(await slotInfo(env, s.id, c))); }
    }
  }
  if (orderRow.kind === "extra" && orderRow.sub_id) {
    await env.SHOWDB.prepare("UPDATE submissions SET status='queued', tier='free', paid_cents=?, paid_ms=? WHERE id=? AND status='pending'").bind(orderRow.cents, now, orderRow.sub_id).run();
    await ensureShow(env, now, c);
    const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(orderRow.sub_id).first();
    if (s) { const sl = await slotInfo(env, s.id, c); if (sl && sl.where === "show") await env.SHOWDB.prepare("UPDATE submissions SET reminded=1 WHERE id=?").bind(s.id).run(); await mailConfirm(env, s, label, slotText(sl)); }
  }
  if (orderRow.kind === "coach") await env.SHOWDB.prepare("UPDATE orders SET delivery='pending' WHERE id=?").bind(orderRow.id).run();
  const p = orderRow.kind === "tier" ? TIERS[orderRow.product].name : orderRow.kind === "extra" ? "Extra Song" : COACH[orderRow.product].name;
  const job = (async () => {
    await mailSaleToDanny(env, p, orderRow.name || orderRow.email, orderRow.cents);
    if (orderRow.kind === "coach") { const o = await env.SHOWDB.prepare("SELECT * FROM orders WHERE id=?").bind(orderRow.id).first(); await deliverOrder(env, o); }
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
  return { settled: true };
}

export async function deliverOrder(env, o) {
  if (!o || o.kind !== "coach") return;
  const now = Date.now();
  const claim = await env.SHOWDB.prepare("UPDATE orders SET delivery='sending', delivery_ms=? WHERE id=? AND (delivery='pending' OR (delivery='sending' AND delivery_ms<?))").bind(now, o.id, now - 300000).run();
  if (!(claim.meta && claim.meta.changes === 1)) return;
  try {
    const A = JSON.parse(o.answers || "{}");
    const sub = o.sub_id ? await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(o.sub_id).first() : null;
    let analysis = null; try { analysis = sub && sub.analysis ? JSON.parse(sub.analysis) : null; } catch (e) {}
    const base = { artist: A.artist || (sub && sub.artist) || o.name || "Artist", title: (sub && sub.title) || A.title || "", answers: A, analysis, duration: sub && sub.duration_s };
    if (sub && sub.status === "played" && sub.vote_count > 0) { const tot = (await env.SHOWDB.prepare("SELECT COUNT(*) n FROM submissions WHERE show_id=?").bind(sub.show_id).first()).n; base.show = { avg: sub.avg_score, n: sub.vote_count, rank: sub.rank, total: tot }; }
    const parts = []; let fb = false;
    const prods = o.product === "bundle" ? ["full", "plan"] : [o.product];
    for (const p of prods) { const r = await buildReport(env, { ...base, product: p }); parts.push(r.text); fb = fb || r.fallback; }
    const text = parts.join("\n\n————————————\n\n") + (o.product === "bundle" ? "\n\nYour song is booked as Super Cut the Line: it plays first on the next show. We will email you the lineup and your results." : "");
    const html = wrap(textToHtml(text));
    const label = COACH[o.product].name;
    const ok = await sendMail(env, { to: o.email, subject: `Your ${label} from DANNYREESE70`, html, text, bcc: DANNY, replyTo: DANNY });
    if (ok) await env.SHOWDB.prepare("UPDATE orders SET delivery='sent', delivery_ms=?, report=?, delivery_err=? WHERE id=?").bind(Date.now(), text, fb ? "sent with basic template (writer unavailable)" : null, o.id).run();
    else throw new Error("mail not accepted");
  } catch (e) {
    const tries = (parseInt((o.delivery_err || "").split(":")[0], 10) || 0) + 1;
    await env.SHOWDB.prepare("UPDATE orders SET delivery=?, delivery_err=? WHERE id=?").bind(tries >= 6 ? "error" : "pending", `${tries}:${String(e).slice(0, 150)}`, o.id).run();
  }
}

export async function reconcile(env, ctx) {
  const now = Date.now();
  const rows = (await env.SHOWDB.prepare("SELECT * FROM orders WHERE status='pending' AND created_ms>? AND last_check_ms<? AND sq_order_id NOT LIKE 'TEST-%' ORDER BY created_ms DESC LIMIT 10").bind(now - 3 * 86400e3, now - 120000).all()).results || [];
  for (const o of rows) {
    await env.SHOWDB.prepare("UPDATE orders SET last_check_ms=? WHERE id=?").bind(now, o.id).run();
    const r = await orderPaid(env, o.sq_order_id, o.cents);
    if (r.paid) await settleOrder(env, o, r.payment_id, ctx);
  }
}

// Cache key for an announcer clip. A sponsor-spot ("brought to you by ...") intro for a submission has different words than the plain intro
// but used to share the same key, so the two overwrote each other and were regenerated every minute. Spot variants get their own "-sp" key.
// Filler spots already have their own "-s-" key. Plain keys are unchanged so existing clips keep working.
export function clipKey(it) {
  const id = it.clip_id || it.sub_id;
  return it.spot && !it.filler ? id + "-sp" : id;
}

// Host intros are now made free on the box (show-tools/kokoro_tts_worker.py, Kokoro am_michael) and uploaded through tts-put.
// The paid Workers AI voice (aura-2) is OFF unless setting "aura_tts_enabled" is "1" (default off). A missing clip is simply skipped by the player.
export async function cloudClips(env, now) {
  if (!env.AI) return;
  try { if (String(await getSetting(env, "aura_tts_enabled", "")) !== "1") return; } catch (e) { return; }
  const shows = (await env.SHOWDB.prepare("SELECT * FROM shows WHERE status='locked' AND start_ms-? < 1500000 AND start_ms+dur_ms > ?").bind(now, now).all()).results || [];
  const done = new Set();
  for (const sh of shows) {
    for (const it of JSON.parse(sh.lineup).items) {
      const ck = clipKey(it);
      if (done.has(ck)) continue;
      done.add(ck);
      const cur = await getSetting(env, "tts_" + ck, "");
      if (cur && cur.startsWith(it.clip_h)) continue;
      try {
        const resp = await env.AI.run("@cf/deepgram/aura-2-en", { text: it.announce.replace("liveonairradiomusicreview.com/submit", "Live On Air Radio Music Review dot com slash submit").replace("liveonairradiomusicreview.com/vote", "Live On Air Radio Music Review dot com slash vote").replace(/DANNYREESE70/g, "Danny Reese seventy"), speaker: "orion", encoding: "linear16", container: "wav", sample_rate: 24000 }, { returnRawResponse: true });
        const buf = await resp.arrayBuffer();
        if (buf.byteLength > 2000) { await env.SHOWAUDIO.put("tts:" + ck, buf); await setSetting(env, "tts_" + ck, it.clip_h + "c"); }
      } catch (e) {}
    }
  }
}


export async function sendOnAirNotes(env, now = Date.now()) {
  try { await ensureOnAirSchema(env); } catch (e) {}
  const rows = (await env.SHOWDB.prepare("SELECT * FROM shows WHERE status='locked' AND start_ms<=? AND start_ms+dur_ms>?").bind(now, now).all()).results || [];
  for (const row of rows) {
    let L;
    try { L = JSON.parse(row.lineup); } catch (e) { continue; }
    const items = (L && L.items) || [];
    const it = items.find((x) => {
      if (!x) return false;
      const t0 = row.start_ms + (Number(x.s_off) || 0);
      const t1 = t0 + (Number(x.dur_ms) || 0);
      return now >= t0 && now < t1;
    });
    if (!it || it.filler || !it.sub_id) continue;
    if (isReplayItem(items, it)) continue;
    const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(it.sub_id).first();
    if (!s || !String(s.email || "").trim()) continue;
    const claim = await env.SHOWDB.prepare("UPDATE submissions SET onair_sent=1 WHERE id=? AND COALESCE(onair_sent,0)=0").bind(s.id).run();
    if (!(claim.meta && claim.meta.changes === 1)) continue;
    await mailOnAir(env, s);
  }
}

export async function tick(env, ctx) {
  try { await ensureVotesSchema(env); } catch (e) {}
  const now = Date.now();
  await setSetting(env, "last_tick_ms", now);
  const c = await cfg(env);
  await ensureShow(env, now, c);
  try { await applyHouseAutoVotes(env, now); } catch (e) {}
  await finalizeShows(env, now);
  await sendReminders(env);
  await sendOnAirNotes(env, now);
  await sendResultMails(env);
  await sendUnpaidSponsorReminders(env);
  try { await endExpiredSponsors(env, now); } catch (e) {}
  await reconcile(env, ctx);
  await cloudClips(env, now);
  const pend = (await env.SHOWDB.prepare("SELECT * FROM orders WHERE kind='coach' AND status='paid' AND (delivery='pending' OR (delivery='sending' AND delivery_ms<?)) LIMIT 3").bind(now - 300000).all()).results || [];
  for (const o of pend) await deliverOrder(env, o);
  const unc = (await env.SHOWDB.prepare("SELECT * FROM submissions WHERE confirm_sent=0 AND created_ms<? AND status IN ('queued','locked') LIMIT 5").bind(now - 120000).all()).results || [];
  for (const s of unc) { await env.SHOWDB.prepare("UPDATE submissions SET confirm_sent=1 WHERE id=?").bind(s.id).run(); await mailConfirm(env, s, fmtClock(c.show_time), slotText(await slotInfo(env, s.id, c))); }
  return { ok: true, now };
}

export async function slotInfo(env, subId, c, now = Date.now()) {
  const s = await env.SHOWDB.prepare("SELECT * FROM submissions WHERE id=?").bind(subId).first();
  if (!s) return null;
  if (s.status === "locked" && s.show_id) {
    const sh = await env.SHOWDB.prepare("SELECT * FROM shows WHERE id=?").bind(s.show_id).first();
    if (sh) { const L = JSON.parse(sh.lineup); const real = L.items.filter((x) => !x.filler); const i = real.findIndex((x) => x.sub_id === subId); const it = real[i];
      return { where: "show", live: sh.start_ms <= now, start_ms: sh.start_ms, pos: i + 1, total: real.length, eta_ms: it ? sh.start_ms + it.s_off : null, show_id: sh.id }; }
  }
  const last = await env.SHOWDB.prepare("SELECT MAX(start_ms) m FROM shows WHERE status='locked'").first();
  return { where: "next", start_ms: nextScheduled(c, Math.max(now, (last && last.m) || 0)), live: false };
}
export function slotText(sl, now = Date.now()) {
  if (!sl) return "";
  if (sl.where === "show") {
    if (sl.live) { const mins = Math.max(0, Math.round((sl.eta_ms - now) / 60000)); return `You're on tonight's LIVE show right now (spot ${sl.pos} of ${sl.total}). Your song plays in about ${mins} minute${mins === 1 ? "" : "s"}. Tune in at liveonairradiomusicreview.com`; }
    return `You're on the show starting ${fmtTime(sl.start_ms)} (spot ${sl.pos} of ${sl.total}).`;
  }
  return sl.start_ms ? `You're booked for the next show: ${fmtTime(sl.start_ms)}.` : "You're in the queue for the next show.";
}
