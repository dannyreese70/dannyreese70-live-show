import { MEG_COHOST_SAMPLE_MP3 } from "./meg_cohost_sample_bytes.js";
// liveonairradiomusicreview.com = the whole DANNYREESE70 LIVE show site, self-contained.
//  * Serves the show pages by proxying the Pages project (nothing else from that site is reachable here).
//  * Hosts the live chat + live state push (Durable Object, WebSockets) at /chat/*.
import { DurableObject } from "cloudflare:workers";
import { staffOn, staffFromRequest, attachStaff, staffChatFields, HOST_NAME } from "./staffchat.js";

const PAGES = { "/": "/show/", "/submit/": "/show/submit/", "/vote/": "/votelive/", "/coaching/": "/show/coaching/", "/terms/": "/show/terms/", "/thanks/": "/show/thanks/", "/free-music-review/": "/show/free-music-review/", "/sponsor/": "/show/sponsor/" };
const PASS = [/^\/api\/show\/(?!admin)/, /^\/cohost(\/|$)/, /^\/show\/host\/[\w.-]+$/, /^\/img\/show-[\w.-]+$/, /^\/js\/(show-[\w.-]+|cohost-dash\.js|qrcode\.min\.js)$/, /^\/style\.css$/];
const CANON = "https://liveonairradiomusicreview.com";
const upstream = (env) => (env.UPSTREAM || "https://dannyreese70.pages.dev").replace(/\/$/, "");

const CORS_OK = /^https:\/\/(www\.)?dannyreese70\.com$/;
function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  if (!CORS_OK.test(origin)) return null;
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "content-type, x-staff-session, x-staff-view",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}
function withCors(request, res, path) {
  if (!path.startsWith("/api/show/") || path.startsWith("/api/show/admin")) return res;
  const c = corsHeaders(request);
  if (!c) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(c)) out.headers.set(k, v);
  return out;
}

const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1" || !!env.LOCAL_DEV;
    if (!isLocal && url.protocol === "http:") { url.protocol = "https:"; return Response.redirect(url.toString(), 301); }
    if (url.hostname === "www.liveonairradiomusicreview.com") return Response.redirect(CANON + url.pathname + url.search, 301);
    let p = url.pathname;
    if (p === "/radio" || p === "/radio/" || p === "/listen" || p === "/listen/") {
      return Response.redirect("https://free.my-control-panel.eu/public/free_live_on_air_radio_music_review_24c66", 302);
    }

    if (p === "/media/meg-cohost-sample.mp3/") { url.pathname = "/media/meg-cohost-sample.mp3"; return Response.redirect(url.toString(), 301); }
    if (p === "/media/meg-cohost-sample.mp3") {
      return new Response(MEG_COHOST_SAMPLE_MP3, { headers: {
        "content-type": "audio/mpeg",
        "content-length": String(MEG_COHOST_SAMPLE_MP3.byteLength),
        "accept-ranges": "bytes",
        "x-robots-tag": "noindex, nofollow",
        "cache-control": "public, max-age=86400",
        "content-disposition": "inline; filename=\"meg-cohost-sample.mp3\""
      }});
    }


    const INDEXNOW_KEY = "c5cf9d041ed0db3913b1b917a0b37645";
    if (p === "/" + INDEXNOW_KEY + ".txt") return new Response(INDEXNOW_KEY + "\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
    if (p === "/robots.txt") return new Response("User-agent: *\nAllow: /\nDisallow: /thanks/\nDisallow: /api/\nDisallow: /media/\nDisallow: /cohost/\nSitemap: " + CANON + "/sitemap.xml\n", { headers: { "content-type": "text/plain" } });
    if (p === "/sitemap.xml") {
      const t = new Date().toISOString().slice(0, 10);
      return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` + ["/", "/submit/", "/vote/", "/coaching/", "/terms/", "/free-music-review/", "/sponsor/"].map((x) => `<url><loc>${CANON}${x}</loc><lastmod>${t}</lastmod></url>`).join("") + `</urlset>`, { headers: { "content-type": "application/xml" } });
    }

    if (p.startsWith("/chat/")) {
      const stub = env.CHAT.get(env.CHAT.idFromName("main-v5"));
      const h = new Headers(request.headers);
      h.set("x-iph", (await sha("ip|" + (request.headers.get("cf-connecting-ip") || "x"))).slice(0, 16));
      const res = await stub.fetch(new Request(request, { headers: h }));
      const out = new Response(res.body, res);
      out.headers.set("x-chat-ver", "20261129b");
      return out;
    }

    if (request.method === "OPTIONS" && p.startsWith("/api/show/") && !p.startsWith("/api/show/admin")) {
      const c = corsHeaders(request);
      return new Response(null, { status: c ? 204 : 403, headers: c || {} });
    }

    // pretty paths without the trailing slash
    if (!p.endsWith("/") && PAGES[p + "/"]) { url.pathname = p + "/"; return Response.redirect(url.toString(), 301); }
    // Old internal paths (/show/, /votelive/, …) still used by some dashboard links
    // Map internal/upstream paths (/show/, /votelive/, …) back to pretty public paths.
    // Named separately so it does not shadow the module-level CANON apex URL
    // (a second const CANON in this function put www, /robots.txt, and /sitemap.xml
    // in the temporal dead zone and made the Worker throw 1101).
    const INTERNAL = Object.fromEntries(Object.entries(PAGES).map(([pretty, up]) => [up, pretty]));
    if (INTERNAL[p]) { url.pathname = INTERNAL[p]; return Response.redirect(url.toString(), 301); }
    if (!p.endsWith("/") && INTERNAL[p + "/"]) { url.pathname = INTERNAL[p + "/"]; return Response.redirect(url.toString(), 301); }
    let target = PAGES[p] || null;
    if (!target && !PASS.some((r) => r.test(p))) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
    target = target || p;

    const h = new Headers(request.headers);
    h.delete("host"); h.delete("origin"); h.delete("referer");
    h.set("x-show-proxy", env.SHOW_TICK_KEY || "");
    h.set("x-show-client-ip", request.headers.get("cf-connecting-ip") || "");
    const up = new Request(upstream(env) + target + url.search, { method: request.method, headers: h, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
    const res = await fetch(up);
    const out = new Response(res.body, res);
    const loc = out.headers.get("location");
    if (loc) out.headers.set("location", loc.replace(/^https?:\/\/[^/]*dannyreese70[^/]*/, url.origin));
    if (PAGES[p]) out.headers.set("Cache-Control", "public, max-age=60");
    return withCors(request, out, p);
  },
};

// ---------------------------------------------------------------- chat + live state push
const NICK_OK = /^[\p{L}\p{N} _.'!-]{2,20}$/u;
const EMAIL_OK = /^[a-z0-9._%+\'!-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const normEmail = (s) => { const e = String(s || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, "").trim().toLowerCase(); if (e.length < 6 || e.length > 80 || !EMAIL_OK.test(e)) return ""; return e; };
const LINK = /(https?:|www\.|\/\/|@[a-z0-9_.-]{2,}\.[a-z]{2,}|\b[a-z0-9-]+\s*[\[(]?\s*(?:\.|dot)\s*[\])]?\s*(?:com|net|org|io|co|me|ly|gg|tv|fm|xyz|info|biz|us|uk|ru|cn|app|dev|link|site|online|store|shop|live|club|to|cc|ws|tk|ml|ga|cf|gq|ink|click|top|icu|fun|page|bio|cam|vip)\b)/i;
const leet = (s) => s.toLowerCase().replace(/[@4]/g, "a").replace(/[3]/g, "e").replace(/[1!|]/g, "i").replace(/0/g, "o").replace(/[$5]/g, "s").replace(/7/g, "t");
// Cussing is fine. Slurs, hate and threats are not.
const HATE = [/n+[i]+g+[aeu]+r*s?\b/, /n+[i]+g+[aeu]+h/, /\bf+[a]+g+(?:o+t+|g+o+t+|s)?\b/, /\bf+[a]+g+o+t/, /\bk+[i]+k+[e]+s?\b/, /\bsp+[i]+c+k?s?\b/, /\bch+[i]+n+k+s?\b/, /\bg+o+o+k+s?\b/, /\bw+e+t+b+a+c+k/, /\btowel ?head/, /\brag ?head/, /\bsand ?n+[i]+g/, /\btr+a+n+(?:y|ie)s?\b/, /\bretard(?:ed|s)?\b/, /\bc+o+o+n+s?\b/, /\bzipper ?head/, /\bjigg?a+b+o+o/, /\bporch ?monkey/, /\bnazi/, /\bheil ?hitler/, /\bwhite ?power/, /\bgas the (?:jews|blacks)/, /\bkill (?:all|every) /, /\bk+y+s\b/, /\bkill ?yourself/, /\bhang yourself/, /\b(?:i'?ll|i will|i'?m gonna|im gonna|i'?m going to|gonna|going to|we'?ll|we will) (?:kill|shoot|stab|murder|rape|hurt|beat|burn|bomb) (?:you|u|him|her|them|ya|y'?all|everyone)/, /\bshoot (?:up|you|the place)/, /\bbomb (?:the|this) /, /\bdeserve to die/, /\bhope you die/, /\bi hope (?:he|she|they) die/, /\brape (?:you|her|him|them)\b/];
const squash = (s) => leet(s).replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const hateHit = (s) => { const a = squash(s), b = a.replace(/(.)\1{2,}/g, "$1$1"); const tight = a.replace(/ /g, ""); return HATE.some((r) => r.test(a) || r.test(b)) || /n+i+g+(a|er)/.test(tight) || /faggot/.test(tight) || /kikes?$/.test(a) || /killyourself/.test(tight) || /nigger|nigga/.test(tight); };
const glyphs = (s) => { try { return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length; } catch (e) { return [...s].length; } };

// code-update: emoji + grapheme length
export class ChatRoomV3 extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, nick TEXT, text TEXT, vid TEXT, iph TEXT, del INTEGER DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS bans(kind TEXT, val TEXT, ts INTEGER, PRIMARY KEY(kind,val))");
    try { this.sql.exec("ALTER TABLE msgs ADD COLUMN role TEXT"); } catch (e) {}
    try { this.sql.exec("ALTER TABLE msgs ADD COLUMN badge TEXT"); } catch (e) {}
    try { this.sql.exec("ALTER TABLE bans ADD COLUMN until_ms INTEGER"); } catch (e) {}
    try { this.sql.exec("ALTER TABLE msgs ADD COLUMN email TEXT"); } catch (e) {}
    this.sql.exec("CREATE TABLE IF NOT EXISTS nickmap(email TEXT PRIMARY KEY, nick TEXT NOT NULL, ts INTEGER)");
    try { this.sql.exec("CREATE UNIQUE INDEX IF NOT EXISTS nickmap_nick ON nickmap(nick COLLATE NOCASE)"); } catch (e) {}
    this.state = null;
  }
  recent(n = 100) {
    try { return this.sql.exec("SELECT id,ts,nick,text,role,badge,email FROM msgs WHERE del=0 ORDER BY id DESC LIMIT ?", n).toArray().reverse(); }
    catch (e) {
      try { return this.sql.exec("SELECT id,ts,nick,text,role,badge FROM msgs WHERE del=0 ORDER BY id DESC LIMIT ?", n).toArray().reverse(); }
      catch (e2) { return this.sql.exec("SELECT id,ts,nick,text FROM msgs WHERE del=0 ORDER BY id DESC LIMIT ?", n).toArray().reverse(); }
    }
  }
  isAdminAtt(a) { return !!(a && (a.staff === "host" || a.staff === "view_meg")); }
  pubMsg(row) { return { id: row.id, ts: row.ts, nick: row.nick, text: row.text, role: row.role || "", badge: row.badge || "" }; }
  staffMsg(row) { const m = this.pubMsg(row); if (row.email) m.email = row.email; return m; }
  async clearUpTo() { try { return +(await this.ctx.storage.get("clear_up_to")) || 0; } catch (e) { return 0; } }
  broadcastMsg(row) {
    const pub = JSON.stringify({ t: "msg", m: this.pubMsg(row) });
    const sta = JSON.stringify({ t: "msg", m: this.staffMsg(row) });
    for (const ws of this.socks()) {
      try {
        const att = ws.deserializeAttachment() || {};
        if (!att.chat) continue;
        ws.send(this.isAdminAtt(att) ? sta : pub);
      } catch (e) {}
    }
  }
  async doClear() {
    const maxRow = this.sql.exec("SELECT MAX(id) AS id FROM msgs").toArray()[0];
    const upTo = (maxRow && maxRow.id) ? +maxRow.id : 0;
    this.sql.exec("UPDATE msgs SET del=1 WHERE del=0");
    await this.ctx.storage.put("clear_up_to", upTo);
    this.broadcast({ t: "clear", up_to: upTo, at: Date.now() }, true);
    return upTo;
  }
  banned(vid, iph, email) {
    const now = Date.now();
    let sql = "SELECT kind,val,ts,until_ms FROM bans WHERE (kind='vid' AND val=?) OR (kind='ip' AND val=?)";
    const args = [vid, iph];
    if (email) { sql += " OR (kind='email' AND val=?)"; args.push(email); }
    const rows = this.sql.exec(sql, ...args).toArray();
    for (const r of rows) {
      if (r.until_ms && +r.until_ms > 0 && +r.until_ms < now) {
        try { this.sql.exec("DELETE FROM bans WHERE kind=? AND val=?", r.kind, r.val); } catch (e) {}
        continue;
      }
      return true;
    }
    return false;
  }
  socks() { return this.ctx.getWebSockets(); }
  broadcast(obj, chatOnly = false) {
    const s = JSON.stringify(obj);
    for (const ws of this.socks()) { try { const a = ws.deserializeAttachment() || {}; if (chatOnly && !a.chat) continue; ws.send(s); } catch (e) {} }
  }

  async fetch(request) {
    this.ensureNicks();
    const url = new URL(request.url);
    if (url.pathname === "/chat/ws") {
      if (request.headers.get("upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
      const vid = (url.searchParams.get("v") || "").toLowerCase();
      if (!/^[a-z0-9-]{8,64}$/.test(vid)) return new Response("bad id", { status: 400 });
      const iph = request.headers.get("x-iph") || "x";
      const pair = new WebSocketPair(); const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);
      let att = { vid, iph, chat: url.searchParams.get("c") === "1" };
      if (staffOn(this.env)) {
        const session = await staffFromRequest(this.env, request);
        const name = session && (session.role === "cohost" || session.role === "view_meg") ? (await this.staffCohostName()) : "";
        att = attachStaff(att, session, name);
      }
      server.serializeAttachment(att);
      const a = server.deserializeAttachment();
      if (a.chat) {
        const rows = this.recent(100);
        const msgs = this.isAdminAtt(a) ? rows.map((r) => this.staffMsg(r)) : rows.map((r) => this.pubMsg(r));
        server.send(JSON.stringify({ t: "hist", msgs, n: this.socks().length, rules: await this.rulesText(), clear_up_to: await this.clearUpTo() }));
      }
      if (this.state) server.send(JSON.stringify({ t: "state", d: this.state, now: Date.now(), n: this.socks().length }));
      this.broadcast({ t: "n", n: this.socks().length });
      const al = await this.ctx.storage.getAlarm(); if (al == null) await this.ctx.storage.setAlarm(Date.now() + 50);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname.startsWith("/chat/admin/")) return this.admin(request, url);
    return new Response("Not found", { status: 404 });
  }


  ensureNicks() {
    if (this._nicksReady) return;
    try { this._nickMigrated = this.migrateNicks(); } catch (e) { this._nickMigrated = 0; }
    this._nicksReady = true;
  }
  reservedNick(nick) {
    const n = String(nick || "").replace(/\s+/g, " ").trim();
    return !n || /^dannyreese70$/i.test(n) || /^meg sable$/i.test(n);
  }
  recordNickEmail(email, nick, ts) {
    if (!email || !nick) return;
    try { this.sql.exec("INSERT OR IGNORE INTO nick_emails(email,nick,ts) VALUES(?,?,?)", email, nick, ts || Date.now()); } catch (e) {}
  }
  claimNick(email, want) {
    const mapped = this.sql.exec("SELECT nick FROM nickmap WHERE email=?", email).toArray()[0];
    if (mapped) {
      this.recordNickEmail(email, mapped.nick, Date.now());
      return { ok: true, nick: mapped.nick, locked: true };
    }
    const nick = String(want || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f]/g, "").replace(/\s+/g, " ").trim();
    if (!nick) return { ok: false, locked: false, error: "" };
    if (!NICK_OK.test(nick)) return { ok: false, locked: false, error: "Pick a nickname with 2 to 20 letters or numbers." };
    if (this.reservedNick(nick)) return { ok: false, locked: false, error: "That name is reserved." };
    const taken = this.sql.exec("SELECT email FROM nickmap WHERE nick = ? COLLATE NOCASE", nick).toArray()[0];
    if (taken) return { ok: false, locked: false, error: "That name is already taken." };
    const now = Date.now();
    try { this.sql.exec("INSERT INTO nickmap(email,nick,ts) VALUES(?,?,?)", email, nick, now); }
    catch (e) {
      const again = this.sql.exec("SELECT nick FROM nickmap WHERE email=?", email).toArray()[0];
      if (again) return { ok: true, nick: again.nick, locked: true };
      return { ok: false, locked: false, error: "That name is already taken." };
    }
    this.recordNickEmail(email, nick, now);
    return { ok: true, nick, locked: true };
  }
  migrateNicks() {
    this.sql.exec("CREATE TABLE IF NOT EXISTS nick_emails(email TEXT NOT NULL, nick TEXT NOT NULL, ts INTEGER, PRIMARY KEY(email, nick))");
    try { this.sql.exec("INSERT OR IGNORE INTO nick_emails(email,nick,ts) SELECT email,nick,ts FROM nickmap"); } catch (e) {}
    let pairs = [];
    try {
      pairs = this.sql.exec("SELECT email, nick, COUNT(*) AS n, MAX(ts) AS last_ts FROM msgs WHERE email IS NOT NULL AND trim(email) != '' AND IFNULL(role,'') NOT IN ('host','cohost') AND nick IS NOT NULL AND trim(nick) != '' GROUP BY email, nick").toArray();
    } catch (e) { pairs = []; }
    const byEmail = new Map();
    for (const p of pairs) {
      const email = normEmail(p.email);
      if (!email) continue;
      const nick = String(p.nick || "").replace(/\s+/g, " ").trim();
      if (!nick) continue;
      this.recordNickEmail(email, nick, p.last_ts || Date.now());
      if (!byEmail.has(email)) byEmail.set(email, []);
      byEmail.get(email).push({ nick, n: p.n || 0, last_ts: p.last_ts || 0 });
    }
    // Do not auto-assign usernames from old messages. Regulars pick a name on next sign-in.
    return 0;
  }
  listUsers() {
    const emailsByNick = new Map();
    const currentByNick = new Map();
    const tsByNick = new Map();
    const add = (nick, email, ts, current) => {
      const n = String(nick || "").replace(/\s+/g, " ").trim();
      const e = normEmail(email);
      if (!n || !e) return;
      if (!emailsByNick.has(n)) emailsByNick.set(n, new Set());
      emailsByNick.get(n).add(e);
      if (current) {
        if (!currentByNick.has(n)) currentByNick.set(n, new Set());
        currentByNick.get(n).add(e);
      }
      tsByNick.set(n, Math.max(tsByNick.get(n) || 0, ts || 0));
    };
    try { for (const r of this.sql.exec("SELECT email,nick,ts FROM nickmap").toArray()) add(r.nick, r.email, r.ts, true); } catch (e) {}
    try { for (const r of this.sql.exec("SELECT email,nick,ts FROM nick_emails").toArray()) add(r.nick, r.email, r.ts, false); } catch (e) {}
    try { for (const r of this.sql.exec("SELECT email,nick,MAX(ts) AS ts FROM msgs WHERE email IS NOT NULL AND trim(email) != '' AND IFNULL(role,'') NOT IN ('host','cohost') GROUP BY email, nick").toArray()) add(r.nick, r.email, r.ts, false); } catch (e) {}
    return [...emailsByNick.entries()].map(([nick, set]) => ({
      nick,
      emails: [...set].sort(),
      current_emails: [...(currentByNick.get(nick) || [])].sort(),
      ts: tsByNick.get(nick) || 0,
    })).sort((a, b) => (b.ts - a.ts) || a.nick.localeCompare(b.nick));
  }

  async rulesText() { try { return (await this.ctx.storage.get("rules")) || ""; } catch (e) { return ""; } }
  async staffCohostName() { try { return (await this.ctx.storage.get("cohost_name")) || "Meg Sable"; } catch (e) { return "Meg Sable"; } }
  isHostRow(row) { return (row && row.role === "host") || (row && row.vid === "host") || (row && row.nick === HOST_NAME && row.role !== "cohost"); }

  async webSocketMessage(ws, data) {
    let m; try { m = JSON.parse(typeof data === "string" ? data : new TextDecoder().decode(data)); } catch (e) { return; }
    const a = ws.deserializeAttachment() || {}; const err = (x) => ws.send(JSON.stringify({ t: "err", m: x }));
    const staffRole = staffOn(this.env) && a.staff;
    if (staffOn(this.env) && m && m.t === "staff") return this.staffOp(ws, a, m, err);
    if (m && m.t === "ident") {
      if (staffRole) return ws.send(JSON.stringify({ t: "you", nick: staffRole === "host" ? HOST_NAME : (staffChatFields(a).nick || ""), locked: true, staff: true }));
      const email = normEmail(m.email);
      if (!email) return err("Enter a valid email to chat. Only the host can see it.");
      if (this.banned(a.vid, a.iph, email)) return err("You have been removed from chat.");
      a.email = email;
      ws.serializeAttachment(a);
      const claimed = this.claimNick(email, m.nick);
      if (claimed.ok) return ws.send(JSON.stringify({ t: "you", nick: claimed.nick, locked: true }));
      if (claimed.error) err(claimed.error);
      return ws.send(JSON.stringify({ t: "you", locked: false }));
    }
    if (!m || m.t !== "chat") return;
    let nick = String(m.nick || "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f]/g, "").replace(/\s+/g, " ").trim();
    // Keep ZWJ (U+200D) so multi-codepoint emoji (family, profession, flags-with-ZWJ) stay intact.
    const text = String(m.text || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\u200b-\u200c\u200e-\u200f\u2028-\u202f]/g, "").replace(/\s+/g, " ").trim();
    const fields = staffRole ? staffChatFields(a) : {};
    if (staffRole === "host") nick = HOST_NAME;
    else if ((staffRole === "cohost" || staffRole === "view_meg") && fields.nick) nick = fields.nick;
    let email = "";
    if (!staffRole) {
      email = normEmail(m.email) || normEmail(a.email) || "";
      if (!email) return err("Enter your email to chat. Only the host can see it.");
      if (this.banned(a.vid, a.iph, email)) return err("You have been removed from chat.");
      a.email = email;
      ws.serializeAttachment(a);
      const claimed = this.claimNick(email, nick);
      if (!claimed.ok) return err(claimed.error || "Pick a nickname with 2 to 20 letters or numbers.");
      nick = claimed.nick;
    } else if (this.banned(a.vid, a.iph)) {
      return err("You have been removed from chat.");
    }
    if (!NICK_OK.test(nick)) return err("Pick a nickname with 2 to 20 letters or numbers.");
    if (!text) return;
    if (glyphs(text) > (staffRole ? 400 : 200)) return err("Keep it under " + (staffRole ? "400" : "200") + " characters.");
    if (!staffRole && (LINK.test(text) || LINK.test(nick))) return err("Links are not allowed in chat.");
    if (hateHit(text) || hateHit(nick)) return err("That message was blocked. No slurs, hate or threats.");
    const now = Date.now();
    const last = this.sql.exec("SELECT ts,text FROM msgs WHERE vid=? OR iph=? ORDER BY id DESC LIMIT 1", a.vid, a.iph).toArray()[0];
    if (!staffRole && last && now - last.ts < 3000) return err("Slow down a little (one message every 3 seconds).");
    if (last && last.text === text && now - last.ts < 30000) return err("You just said that.");
    const role = fields.role || "";
    const badge = fields.badge || "";
    if (!staffRole && email) this.recordNickEmail(email, nick, now);
    const r = this.sql.exec("INSERT INTO msgs(ts,nick,text,vid,iph,role,badge,email) VALUES(?,?,?,?,?,?,?,?) RETURNING id", now, nick, text, staffRole === "host" ? "host" : a.vid, a.iph, role, badge, email || null).toArray()[0];
    this.sql.exec("DELETE FROM msgs WHERE id < ?", r.id - 500);
    this.broadcastMsg({ id: r.id, ts: now, nick, text, role, badge, email: email || "" });
  }
  async webSocketClose(ws) { try { ws.close(); } catch (e) {} setTimeout(() => this.broadcast({ t: "n", n: this.socks().filter((w) => w !== ws && w.readyState === 1).length }), 50); }
  async webSocketError(ws) { try { ws.close(); } catch (e) {} }

  // State push: while anyone is connected, fetch the show state once and hand it to everybody (so viewers don't each poll).
  async alarm() {
    const n = this.socks().length; if (!n) return;
    let wait = 3000;
    try {
      const r = await fetch((this.env.UPSTREAM || "https://dannyreese70.pages.dev").replace(/\/$/, "") + "/api/show/state", { headers: { "x-show-proxy": this.env.SHOW_TICK_KEY || "" } });
      const j = await r.json(); this.state = j;
      this.broadcast({ t: "state", d: j, now: Date.now(), n });
      if (j.phase !== "live") { const ms = j.show ? j.show.start_ms - Date.now() : (j.next_start_ms || 0) - Date.now(); wait = ms > 0 && ms < 90000 ? 3000 : 10000; }
    } catch (e) { wait = 5000; }
    await this.ctx.storage.setAlarm(Date.now() + wait);
  }

  async admin(request, url) {
    if (!this.env.SHOW_TICK_KEY || request.headers.get("x-tick-key") !== this.env.SHOW_TICK_KEY) return new Response("Forbidden", { status: 403 });
    const op = url.pathname.split("/")[3]; let b = {}; if (request.method === "POST") { try { b = await request.json(); } catch (e) {} }
    const J = (o) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });
    if (op === "list") return J({ ok: true, ver: "20261129b", viewers: this.socks().length, msgs: this.sql.exec("SELECT id,ts,nick,text,email,substr(vid,1,8) vid,substr(iph,1,8) iph,del FROM msgs ORDER BY id DESC LIMIT 200").toArray(), bans: this.sql.exec("SELECT kind,val,ts,until_ms FROM bans ORDER BY ts DESC LIMIT 100").toArray(), nicks: this.sql.exec("SELECT email,nick,ts FROM nickmap ORDER BY ts DESC LIMIT 500").toArray(), users: this.listUsers(), migrated: this._nickMigrated || 0 });
    if (op === "resetregulars") {
      this.ensureNicks();
      try { this.sql.exec("INSERT OR IGNORE INTO nick_emails(email,nick,ts) SELECT email,nick,ts FROM nickmap"); } catch (e) {}
      const rows = this.sql.exec("SELECT email,nick FROM nickmap").toArray();
      const reset = rows.length;
      this.sql.exec("DELETE FROM nickmap");
      return J({ ok: true, reset, nicks: 0, users: this.listUsers().length });
    }
    if (op === "forget") {
      const email = normEmail(b.email);
      if (!email) return J({ ok: false, error: "email required" });
      this.sql.exec("DELETE FROM nickmap WHERE email=?", email);
      try { this.sql.exec("DELETE FROM nick_emails WHERE email=?", email); } catch (e) {}
      try { this.sql.exec("DELETE FROM msgs WHERE email=?", email); } catch (e) {}
      return J({ ok: true });
    }
    if (op === "import") {
      const nicks = Array.isArray(b.nicks) ? b.nicks : [];
      const msgs = Array.isArray(b.msgs) ? b.msgs : [];
      const bans = Array.isArray(b.bans) ? b.bans : [];
      const have = this.sql.exec("SELECT COUNT(*) AS n FROM nickmap").toArray()[0];
      const msgHave = this.sql.exec("SELECT COUNT(*) AS n FROM msgs").toArray()[0];
      if ((have && have.n > 0 || msgHave && msgHave.n > 0) && !b.force) return J({ ok: false, error: "already has data" });
      for (const r of bans) {
        try { this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES(?,?,?,?)", r.kind, r.val, r.ts || Date.now(), r.until_ms || 0); } catch (e) {}
      }
      for (const r of nicks) {
        const email = normEmail(r.email);
        const nick = String(r.nick || "").replace(/\s+/g, " ").trim();
        if (!email || !nick) continue;
        try { this.recordNickEmail(email, nick, r.ts || Date.now()); } catch (e) {}
        if (b.skip_nicks) continue;
        try { this.sql.exec("INSERT OR IGNORE INTO nickmap(email,nick,ts) VALUES(?,?,?)", email, nick, r.ts || Date.now()); } catch (e) {}
      }
      for (const u of (Array.isArray(b.users) ? b.users : [])) {
        const nick = String(u.nick || "").replace(/\s+/g, " ").trim();
        for (const em of (u.emails || [])) {
          const email = normEmail(em);
          if (email && nick) try { this.recordNickEmail(email, nick, u.ts || Date.now()); } catch (e) {}
        }
      }
      for (const r of msgs) {
        try { this.sql.exec("INSERT OR IGNORE INTO msgs(id,ts,nick,text,vid,iph,del,role,badge,email) VALUES(?,?,?,?,?,?,?,?,?,?)", r.id, r.ts, r.nick, r.text, r.vid || "", r.iph || "", r.del || 0, r.role || "", r.badge || "", r.email || null); } catch (e) {}
      }
      this._nicksReady = false;
      this.ensureNicks();
      return J({ ok: true, nicks: nicks.length, msgs: msgs.length, bans: bans.length, migrated: this._nickMigrated || 0 });
    }
    if (op === "delete") { this.sql.exec("UPDATE msgs SET del=1 WHERE id=?", +b.id || 0); this.broadcast({ t: "del", id: +b.id || 0 }, true); return J({ ok: true }); }
    if (op === "ban") {
      const now = Date.now();
      const direct = normEmail(b.email || b.val);
      if (direct && (b.kind === "email" || b.email)) {
        this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('email',?,?,?)", direct, now, 0);
        const ids = this.sql.exec("SELECT id FROM msgs WHERE email=? AND del=0", direct).toArray();
        this.sql.exec("UPDATE msgs SET del=1 WHERE email=?", direct);
        for (const x of ids) this.broadcast({ t: "del", id: x.id }, true);
        for (const ws of this.socks()) { const a = ws.deserializeAttachment() || {}; if (a.email === direct) { try { ws.send(JSON.stringify({ t: "err", m: "You have been removed from chat." })); } catch (e) {} } }
        return J({ ok: true, removed: ids.length, email: direct });
      }
      const m = this.sql.exec("SELECT vid,iph,email FROM msgs WHERE id=?", +b.id || 0).toArray()[0]; if (!m) return J({ ok: false, error: "No such message" });
      this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('vid',?,?,?)", m.vid, now, 0);
      this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('ip',?,?,?)", m.iph, now, 0);
      if (m.email) this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('email',?,?,?)", m.email, now, 0);
      const ids = this.sql.exec("SELECT id FROM msgs WHERE (vid=? OR iph=? OR (email IS NOT NULL AND email=?)) AND del=0", m.vid, m.iph, m.email || "").toArray();
      this.sql.exec("UPDATE msgs SET del=1 WHERE vid=? OR iph=? OR (email IS NOT NULL AND email=?)", m.vid, m.iph, m.email || "");
      for (const x of ids) this.broadcast({ t: "del", id: x.id }, true);
      for (const ws of this.socks()) { const a = ws.deserializeAttachment() || {}; if (a.vid === m.vid || a.iph === m.iph || (m.email && a.email === m.email)) { try { ws.send(JSON.stringify({ t: "err", m: "You have been removed from chat." })); } catch (e) {} } }
      return J({ ok: true, removed: ids.length });
    }
    if (op === "unban") { this.sql.exec("DELETE FROM bans WHERE kind=? AND val=?", String(b.kind || ""), String(b.val || "")); return J({ ok: true }); }
    if (op === "clear") { const upTo = await this.doClear(); return J({ ok: true, up_to: upTo }); }
    if (op === "undel") {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map((x) => +x).filter((x) => x > 0);
      for (const id of ids) this.sql.exec("UPDATE msgs SET del=0 WHERE id=?", id);
      return J({ ok: true, n: ids.length });
    }
    if (op === "say") {
      const nick = String(b.nick || "DANNYREESE70").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f]/g, "").replace(/\s+/g, " ").trim();
      const text = String(b.text || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/[\u200b-\u200c\u200e-\u200f\u2028-\u202f]/g, "").replace(/\s+/g, " ").trim();
      if (!NICK_OK.test(nick)) return J({ ok: false, error: "bad nick" });
      if (!text) return J({ ok: false, error: "empty" });
      if (glyphs(text) > 200) return J({ ok: false, error: "too long" });
      const now = Date.now();
      const r = this.sql.exec("INSERT INTO msgs(ts,nick,text,vid,iph,role,badge,email) VALUES(?,?,?,?,?,?,?,?) RETURNING id", now, nick, text, "host", "host", nick === HOST_NAME ? "host" : "", "", null).toArray()[0];
      this.sql.exec("DELETE FROM msgs WHERE id < ?", r.id - 500);
      const m = { id: r.id, ts: now, nick, text, role: nick === HOST_NAME ? "host" : "", badge: "" };
      this.broadcastMsg({ ...m, email: "" });
      return J({ ok: true, m });
    }
    return J({ ok: false, error: "unknown op" });
  }

  async staffOp(ws, a, m, err) {
    const role = a.staff;
    if (!role) return err("Sign in as host or co-host to do that.");
    const op = String(m.op || "");
    const id = +m.id || 0;
    const now = Date.now();
    const isHost = role === "host";
    const isCo = role === "cohost" || role === "view_meg";
    if (op === "delete") {
      const row = this.sql.exec("SELECT id,role,vid,nick FROM msgs WHERE id=?", id).toArray()[0];
      if (!row) return err("No such message.");
      if (!isHost && this.isHostRow(row)) return err("You cannot delete the host's messages.");
      this.sql.exec("UPDATE msgs SET del=1 WHERE id=?", id);
      this.broadcast({ t: "del", id }, true);
      return;
    }
    if (op === "mute") {
      const row = this.sql.exec("SELECT vid,iph,role,nick,email FROM msgs WHERE id=?", id).toArray()[0];
      if (!row) return err("No such message.");
      if (!isHost && this.isHostRow(row)) return err("You cannot mute the host.");
      let mins = +m.mins || 0;
      if (isCo && !isHost) {
        if (![5, 10, 15, 30, 60].includes(mins)) mins = 10;
      }
      const until = mins > 0 ? now + mins * 60000 : 0;
      this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('vid',?,?,?)", row.vid, now, until);
      this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('ip',?,?,?)", row.iph, now, until);
      if (row.email) this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('email',?,?,?)", row.email, now, until);
      if (isHost && mins === 0) {
        const ids = this.sql.exec("SELECT id FROM msgs WHERE (vid=? OR iph=? OR (email IS NOT NULL AND email=?)) AND del=0", row.vid, row.iph, row.email || "").toArray();
        this.sql.exec("UPDATE msgs SET del=1 WHERE vid=? OR iph=? OR (email IS NOT NULL AND email=?)", row.vid, row.iph, row.email || "");
        for (const x of ids) this.broadcast({ t: "del", id: x.id }, true);
      }
      for (const sock of this.socks()) {
        const att = sock.deserializeAttachment() || {};
        if (att.vid === row.vid || att.iph === row.iph || (row.email && att.email === row.email)) {
          try { sock.send(JSON.stringify({ t: "err", m: mins ? ("You are muted for " + mins + " minutes.") : "You have been removed from chat." })); } catch (e) {}
        }
      }
      return;
    }
    if (op === "unmute") {
      if (!isHost) return err("Only the host can unmute that way.");
      this.sql.exec("DELETE FROM bans WHERE kind=? AND val=?", String(m.kind || "vid"), String(m.val || ""));
      return;
    }
    if (op === "clear") {
      if (!isHost) return err("Only the host can clear chat.");
      await this.doClear();
      return;
    }
    if (op === "banemail") {
      if (!isHost) return err("Only the host can ban an email.");
      const email = normEmail(m.email || m.val);
      if (!email) return err("Enter the email to ban.");
      this.sql.exec("INSERT OR REPLACE INTO bans(kind,val,ts,until_ms) VALUES('email',?,?,?)", email, now, 0);
      const ids = this.sql.exec("SELECT id FROM msgs WHERE email=? AND del=0", email).toArray();
      this.sql.exec("UPDATE msgs SET del=1 WHERE email=?", email);
      for (const x of ids) this.broadcast({ t: "del", id: x.id }, true);
      for (const sock of this.socks()) {
        const att = sock.deserializeAttachment() || {};
        if (att.email === email) {
          try { sock.send(JSON.stringify({ t: "err", m: "You have been removed from chat." })); } catch (e) {}
        }
      }
      return;
    }
    if (op === "rules") {
      if (!isHost) return err("Only the host can change the rules.");
      const text = String(m.text || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
      if (text.length < 2 || text.length > 200) return err("Keep the rules under 200 characters.");
      await this.ctx.storage.put("rules", text);
      this.broadcast({ t: "rules", text }, true);
      return;
    }
    if (op === "name") {
      if (role !== "cohost" && role !== "view_meg") return err("Only the co-host can change that name.");
      const name = String(m.name || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
      if (!NICK_OK.test(name)) return err("Pick a name with 2 to 20 letters or numbers.");
      if (role === "cohost") await this.ctx.storage.put("cohost_name", name);
      a.staffName = name;
      ws.serializeAttachment(a);
      return;
    }
    return err("Unknown action.");
  }

}
export { ChatRoomV3 as ChatRoomV2 };
export { ChatRoomV3 as ChatRoom };
