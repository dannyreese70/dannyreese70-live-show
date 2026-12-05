// Staff HTTP API (CHAT_STAFF or STAFF_PREVIEW). Co-host tokens never reach admin handlers.
import { rid } from "./showcfg.js";
import * as S from "./staff.js";
import { handleCohostSongs } from "./cohostsongs.js";
import * as T from "./tips.js";

function cookieClear() {
  return S.cookieHeader("", 0);
}

export async function handleStaffApi(env, request, parts) {
  if (!S.staffEnabled(env)) return S.json({ ok: false, error: "Not found" }, 404);
  await S.ensureStaff(env);
  const sub = parts[1] || "";
  const session = await S.readStaffSession(env, request);

  if (sub === "login" && request.method === "POST") {
    let b = {};
    try { b = await request.json(); } catch (e) {}
    const role = await S.loginWithToken(env, b.token);
    if (!role) return S.json({ ok: false, error: "That sign-in link is not valid." }, 403);
    if (role === "view_meg") {
      const tok = await S.makeStaffSession(env, "view_meg", 2);
      await S.audit(env, "danny", "view_meg", "login", "view-cookie-only");
      return S.json({ ok: true, role: "view_meg", is_view: true }, 200, { "set-cookie": S.viewCookieHeader(tok, S.VIEW_MAX_AGE) });
    }
    const tok = await S.makeStaffSession(env, role);
    await S.audit(env, role === "cohost" ? "meg" : "danny", role, "login", "");
    const pub = await S.staffPublic(env, { role, actor: role === "cohost" ? "meg" : "danny" });
    return S.json(pub, 200, { "set-cookie": S.cookieHeader(tok, 12 * 3600) });
  }

  if (sub === "exit-view" && (request.method === "POST" || request.method === "GET")) {
    const headers = { "set-cookie": S.viewCookieHeader("", 0), "cache-control": "no-store" };
    if (request.method === "GET" && !((request.headers.get("accept") || "").includes("application/json"))) {
      return new Response(null, { status: 303, headers: { ...headers, location: "https://liveonairradiomusicreview.com/" } });
    }
    return S.json({ ok: true, cleared: true }, 200, headers);
  }

  if (sub === "enter-host") {
    const u = new URL(request.url);
    let raw = (u.searchParams.get("s") || "").trim();
    if (!raw && request.method === "POST") {
      try { const b = await request.json(); raw = String(b.s || b.token || "").trim(); } catch (e) {}
    }
    const sess = await S.parseSessionToken(env, raw);
    if (!sess || sess.role !== "host") return S.json({ ok: false, error: "That host sign-in is not valid." }, 403);
    // Sets the main staff cookie to host, replacing any leftover view_meg value.
    const headers = { "set-cookie": S.cookieHeader(sess.token, Math.max(60, Math.floor((sess.exp - Date.now()) / 1000))), "cache-control": "no-store", "location": "https://liveonairradiomusicreview.com/" };
    return new Response(null, { status: 303, headers });
  }

  if (sub === "logout" && request.method === "POST") {
    return S.json({ ok: true }, 200, { "set-cookie": cookieClear() });
  }

  if (sub === "me" || (sub === "session" && request.method === "GET")) {
    const headers = {};
    const stale = S.clearStaleViewMainCookie(request);
    if (stale) headers["set-cookie"] = stale;
    if (!session) return S.json(sub === "me" ? { ok: true, role: null } : { ok: false, role: null }, sub === "me" ? 200 : 401, headers);
    const pub = await S.staffPublic(env, session);
    pub.chat_origin = env.CHAT_ORIGIN || (await S.getSetting(env, "staff_chat_origin", "")) || "";
    if (sub === "session") pub.session = session.token;
    return S.json(pub, 200, headers);
  }

  if (!session) return S.json({ ok: false, error: "Sign in required" }, 401);
  const isDesk = session.role === "cohost" || session.role === "view_meg";

  if (sub === "name" && request.method === "POST") {
    if (!isDesk) return S.forbidden();
    let b = {};
    try { b = await request.json(); } catch (e) {}
    const name = String(b.name || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    if (!/^[\p{L}\p{N} _.'!-]{2,20}$/u.test(name)) return S.json({ ok: false, error: "Pick a name with 2 to 20 letters or numbers." }, 400);
    if (session.role === "cohost") await S.saveProfile(env, { display_name: name }, S.COHOST_SETTING_KEYS);
    await S.audit(env, session.actor, session.role, "name", session.role === "view_meg" ? "view-as (not saved)" : name);
    if (session.role === "view_meg") return S.json({ ok: true, name: (await S.getProfile(env)).display_name, saved: false, view: true });
    return S.json({ ok: true, name, saved: true });
  }

  if (sub === "settings" && request.method === "GET") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    const p = await S.getProfile(env);
    return S.json({ ok: true, profile: S.publicProfile(p, { forCohost: true }), posts: S.pickedQuickPosts(p), all_posts: S.QUICK_POSTS });
  }

  if (sub === "settings" && request.method === "POST") {
    if (!isDesk) return S.forbidden();
    let b = {};
    try { b = await request.json(); } catch (e) {}
    if (session.role === "view_meg") {
      return S.json({ ok: true, saved: false, view: true, profile: S.publicProfile(await S.getProfile(env), { forCohost: true }) });
    }
    const next = await S.saveProfile(env, b, S.COHOST_SETTING_KEYS);
    await S.audit(env, "meg", "cohost", "settings", Object.keys(S.cleanProfile(b, S.COHOST_SETTING_KEYS)).join(","));
    return S.json({ ok: true, saved: true, profile: S.publicProfile(next, { forCohost: true }), posts: S.pickedQuickPosts(next) });
  }

  if (sub === "payouts" && request.method === "GET") {
    if (!isDesk) return S.forbidden();
    const includeMethod = session.role === "cohost";
    const sum = await S.megShareSummary(env, { includeMethod: false });
    const history = await S.payoutHistory(env, { includeHandle: false });
    const tipSum = await T.tipShareSummary(env);
    const tipHist = await T.tipPayoutHistory(env);
    const out = {
      ok: true,
      share_cents: sum.share_cents,
      paid_cents: sum.paid_cents,
      owed_cents: sum.owed_cents,
      history: history.map((r) => ({ id: r.id, amount_cents: r.amount_cents, paid_ms: r.paid_ms })),
      tips: T.publicTipView(tipSum, tipHist),
      is_view: session.role === "view_meg",
    };
    if (includeMethod) {
      const m = await S.megMethod(env);
      out.method = m ? { method: m.method, handle: m.handle, updated_ms: m.updated_ms } : null;
    } else {
      out.method = null;
      out.handle_hidden = true;
    }
    return S.json(out);
  }

  if (sub === "payout-method" && request.method === "POST") {
    if (session.role !== "cohost") return S.forbidden();
    let b = {};
    try { b = await request.json(); } catch (e) {}
    const method = String(b.method || "").toLowerCase();
    if (!S.PAYOUT_METHODS.includes(method)) return S.json({ ok: false, error: "Pick a payout method." }, 400);
    const handle = S.cleanHandle(method, b.handle);
    if (!handle) return S.json({ ok: false, error: "Enter a PayPal email or paypal.me, a Cash App $cashtag, a Venmo handle, a Zelle email or phone, or a short note. Do not enter bank, card or routing numbers." }, 400);
    await env.SHOWDB.prepare("INSERT INTO meg_payout_method(id,method,handle,updated_ms) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET method=excluded.method, handle=excluded.handle, updated_ms=excluded.updated_ms")
      .bind(method, handle, Date.now()).run();
    await S.audit(env, "meg", "cohost", "payout-method", method);
    return S.json({ ok: true, method, handle });
  }

  if (sub === "promo") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    const p = await S.getProfile(env);
    return S.json({ ok: true, posts: S.PROMO_POSTS, tips: S.SAFETY_TIPS, name: p.display_name, sponsor_ref: p.sponsor_ref });
  }

  if (sub === "sponsor-stats") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    const p = await S.getProfile(env);
    const sales = await S.refSalesCount(env, p.sponsor_ref);
    return S.json({ ok: true, ref: p.sponsor_ref, sales, link: "https://liveonairradiomusicreview.com/sponsor/?ref=" + encodeURIComponent(p.sponsor_ref) });
  }

  if (sub === "live-sponsors") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    const { listDeskSponsors } = await import("./sponsors.js");
    return S.json({ ok: true, sponsors: await listDeskSponsors(env) });
  }

  if (sub === "sponsor-post" && request.method === "POST") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    let b = {};
    try { b = await request.json(); } catch (e) {}
    const { postPaidSponsorChat } = await import("./sponsors.js");
    const nick = (session.role === "host") ? "DANNYREESE70" : ((await S.staffPublic(env, session)).name || "Meg Sable");
    const r = await postPaidSponsorChat(env, b.id, nick);
    return S.json({ ok: !!r.ok, error: r.error || undefined, posted: !!r.posted, read_line: r.read_line }, r.status || (r.ok ? 200 : 400));
  }

  if (sub === "songs") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    return await handleCohostSongs(env, request, parts, session);
  }

  if (sub === "sponsor-media" && request.method === "POST") {
    if (!isDesk && session.role !== "host") return S.forbidden();
    const { handleStaffSponsorMedia } = await import("./sponsors.js");
    return await handleStaffSponsorMedia(env, request);
  }

  return S.json({ ok: false, error: "Unknown" }, 404);
}

export async function handleAdminMeg(env, request, op, b, validSession) {
  if (!S.staffEnabled(env)) return S.json({ ok: false, error: "Not found" }, 404);
  await S.ensureStaff(env);
  const profile = await S.getProfile(env);

  if (op === "meg-payouts" && request.method !== "POST") {
    const sum = await S.megShareSummary(env, { includeMethod: true });
    const history = await S.payoutHistory(env, { includeHandle: false });
    const tipSum = await T.tipShareSummary(env);
    const tipHist = await T.tipPayoutHistory(env);
    const out = S.adminPayoutView(sum, history);
    out.tips = { ...T.publicTipView(tipSum, tipHist), can_pay: !!sum.has_method };
    return S.json(out);
  }
  if (op === "meg-payouts" && request.method === "POST") {
    const action = String((b && b.action) || "mark");
    if (action === "view") {
      const tok = await S.makeStaffSession(env, "view_meg", 2);
      await S.audit(env, "danny", "admin", "view-as-meg", "start");
      // View session goes only in the short-lived view cookie (set on /cohost/?s=). Never overwrite the host cookie.
      return S.json({ ok: true, url: "https://liveonairradiomusicreview.com/cohost/?s=" + encodeURIComponent(tok) });
    }
    if (action === "host-session") {
      const tok = await S.makeStaffSession(env, "host");
      await S.audit(env, "danny", "admin", "host-session", "start");
      return S.json({
        ok: true,
        url: "https://liveonairradiomusicreview.com/api/show/staff/enter-host?s=" + encodeURIComponent(tok),
      }, 200, { "set-cookie": S.cookieHeader(tok, 12 * 3600) });
    }
    if (action === "mark") {
      const sum = await S.megShareSummary(env, { includeMethod: true });
      const owed = sum.owed_cents;
      let cents = b.all === false && b.cents != null ? Math.floor(+b.cents) : owed;
      if (!Number.isFinite(cents) || cents <= 0) return S.json({ ok: false, error: "Nothing is owed right now." }, 400);
      if (cents > owed) cents = owed;
      const id = "PAY" + rid(8);
      const m = sum.method;
      await env.SHOWDB.prepare("INSERT INTO meg_payouts(id,amount_cents,paid_ms,method,handle,note,by_who) VALUES(?,?,?,?,?,?,?)")
        .bind(id, cents, Date.now(), m && m.method || "", m && m.handle || "", String(b.note || "").slice(0, 200), "danny").run();
      await S.audit(env, "danny", "admin", "mark-paid", String(cents));
      const next = await S.megShareSummary(env, { includeMethod: true });
      const history = await S.payoutHistory(env, { includeHandle: false });
      const tipSum = await T.tipShareSummary(env);
      const tipHist = await T.tipPayoutHistory(env);
      const out = S.adminPayoutView(next, history);
      out.tips = { ...T.publicTipView(tipSum, tipHist), can_pay: !!next.has_method };
      return S.json(out);
    }
    return S.json({ ok: false, error: "Unknown action" }, 400);
  }

  if (op === "meg-tip-payouts" && request.method !== "POST") {
    const sum = await S.megShareSummary(env, { includeMethod: true });
    const tipSum = await T.tipShareSummary(env);
    const tipHist = await T.tipPayoutHistory(env);
    return S.json({ ok: true, tips: { ...T.publicTipView(tipSum, tipHist), can_pay: !!sum.has_method } });
  }
  if (op === "meg-tip-payouts" && request.method === "POST") {
    const action = String((b && b.action) || "mark");
    if (action === "mark") {
      const shareSum = await S.megShareSummary(env, { includeMethod: true });
      const tipSum = await T.tipShareSummary(env);
      const owed = tipSum.tip_owed_cents;
      const fee = tipSum.tip_fee_cents;
      if (!Number.isFinite(owed) || owed <= 0) return S.json({ ok: false, error: "Nothing is owed in tips right now." }, 400);
      const id = "TIPPAY" + rid(8);
      const m = shareSum.method;
      await T.ensureTipTables(env);
      await env.SHOWDB.prepare("INSERT INTO meg_tip_payouts(id,amount_cents,fee_cents,paid_ms,method,handle,note,by_who) VALUES(?,?,?,?,?,?,?,?)")
        .bind(id, owed, fee, Date.now(), m && m.method || "", m && m.handle || "", String(b.note || "").slice(0, 200), "danny").run();
      await S.audit(env, "danny", "admin", "mark-tips-paid", String(owed) + "+fee" + String(fee));
      const nextShare = await S.megShareSummary(env, { includeMethod: true });
      const nextTips = await T.tipShareSummary(env);
      const history = await S.payoutHistory(env, { includeHandle: false });
      const tipHist = await T.tipPayoutHistory(env);
      const out = S.adminPayoutView(nextShare, history);
      out.tips = { ...T.publicTipView(nextTips, tipHist), can_pay: !!nextShare.has_method };
      return S.json(out);
    }
    return S.json({ ok: false, error: "Unknown action" }, 400);
  }

  if (op === "paymegtips") {
    const u = new URL(request.url);
    const amt = Math.floor(+u.searchParams.get("amt") || +(b && b.amt) || 0);
    const sum = await S.megShareSummary(env, { includeMethod: true });
    const tipSum = await T.tipShareSummary(env);
    const cents = amt > 0 && amt <= tipSum.tip_owed_cents ? amt : tipSum.tip_owed_cents;
    if (!(cents > 0)) return S.json({ ok: false, error: "Nothing is owed in tips right now." }, 400);
    const pay = sum.method ? S.payMegLink(sum.method.method, sum.method.handle, cents) : null;
    if (pay && pay.url) {
      await S.audit(env, "danny", "admin", "paymegtips-redirect", String(cents));
      return new Response(null, { status: 302, headers: { location: pay.url, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
    }
    if (pay && pay.copy) {
      await S.audit(env, "danny", "admin", "paymegtips-page", String(cents));
      const dollars = (cents / 100).toFixed(2);
      const handle = pay.copy;
      const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content="noindex,nofollow"><title>Pay Meg Tips</title>
<style>body{font:18px system-ui,sans-serif;background:#111;color:#f2efe9;max-width:32rem;margin:2rem auto;padding:0 16px}h1{color:#ffc107}code{background:#000;padding:8px 10px;border-radius:8px;display:inline-block}button{font:inherit;font-weight:700;background:#ffc107;color:#000;border:0;border-radius:8px;padding:12px 16px;cursor:pointer}</style>
<h1>${escHtml(pay.label || "Send this tip payout")}</h1>
<p>Send <b>$${dollars}</b> for tips (after the send fee). This page is only the pay step — her payout details are not shown on your admin dashboard.</p>
<p>Recipient: <code id=h></code></p>
<p><button type=button id=c>Copy and close</button> <a href="/admin/show#megs-dashboard" style="color:#ffc107">Back to Meg's Dashboard</a></p>
<script>var h=${jsonLit(handle)};document.getElementById('h').textContent=h;document.getElementById('c').onclick=function(){navigator.clipboard.writeText(h).then(function(){document.getElementById('c').textContent='Copied';setTimeout(function(){history.back()},600)}).catch(function(){prompt('Copy this:',h)})};</script>`;
      return new Response(html, { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });
    }
    return S.json({ ok: false, error: "No payout method is saved yet." }, 400);
  }

  if (op === "paymeg") {
    const u = new URL(request.url);
    const amt = Math.floor(+u.searchParams.get("amt") || +(b && b.amt) || 0);
    const sum = await S.megShareSummary(env, { includeMethod: true });
    const cents = amt > 0 && amt <= sum.owed_cents ? amt : sum.owed_cents;
    const pay = sum.pay && cents !== sum.owed_cents && sum.method
      ? S.payMegLink(sum.method.method, sum.method.handle, cents)
      : sum.pay;
    if (pay && pay.url) {
      await S.audit(env, "danny", "admin", "paymeg-redirect", String(cents));
      return new Response(null, { status: 302, headers: { location: pay.url, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
    }
    if (pay && pay.copy) {
      await S.audit(env, "danny", "admin", "paymeg-page", String(cents));
      const dollars = (cents / 100).toFixed(2);
      const handle = pay.copy;
      const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content="noindex,nofollow"><title>Pay Meg</title>
<style>body{font:18px system-ui,sans-serif;background:#111;color:#f2efe9;max-width:32rem;margin:2rem auto;padding:0 16px}h1{color:#ffc107}code{background:#000;padding:8px 10px;border-radius:8px;display:inline-block}button{font:inherit;font-weight:700;background:#ffc107;color:#000;border:0;border-radius:8px;padding:12px 16px;cursor:pointer}</style>
<h1>${escHtml(pay.label || "Send this payout")}</h1>
<p>Send <b>$${dollars}</b>. This page is only the pay step — her payout details are not shown on your admin dashboard.</p>
<p>Recipient: <code id=h></code></p>
<p><button type=button id=c>Copy and close</button> <a href="/admin/show#megs-dashboard" style="color:#ffc107">Back to Meg's Dashboard</a></p>
<script>var h=${jsonLit(handle)};document.getElementById('h').textContent=h;document.getElementById('c').onclick=function(){navigator.clipboard.writeText(h).then(function(){document.getElementById('c').textContent='Copied';setTimeout(function(){history.back()},600)}).catch(function(){prompt('Copy this:',h)})};</script>`;
      return new Response(html, { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "x-frame-options": "DENY" } });
    }
    return S.json({ ok: false, error: "No payout method is saved yet." }, 400);
  }

  if (op === "cohost-settings") {
    if (request.method === "GET") {
      const sales = await S.refSalesCount(env, profile.sponsor_ref);
      return S.json({
        ok: true,
        profile: S.publicProfile(profile, { forCohost: false }),
        posts: S.QUICK_POSTS,
        promo: S.PROMO_POSTS,
        tips: S.SAFETY_TIPS,
        sales,
        ref_link: "https://liveonairradiomusicreview.com/sponsor/?ref=" + encodeURIComponent(profile.sponsor_ref || "meg"),
      });
    }
    if (request.method === "POST") {
      const action = String((b && b.action) || "save");
      if (action === "save") {
        const next = await S.saveProfile(env, b, S.ADMIN_SETTING_KEYS);
        await S.audit(env, "danny", "admin", "cohost-settings", "save");
        return S.json({ ok: true, saved: true, profile: S.publicProfile(next, { forCohost: false }) });
      }
      if (action === "replace") {
        const next = await S.saveProfile(env, b, S.ADMIN_SETTING_KEYS);
        try { await env.SHOWDB.prepare("DELETE FROM meg_payout_method WHERE id=1").run(); } catch (e) {}
        const token = freshToken();
        await S.saveTokenHash(env, "staff_cohost_token_hash", token);
        await S.audit(env, "danny", "admin", "replace-cohost", next.display_name);
        const origin = (env.SHOW_ORIGIN || "").replace(/\/$/, "") || new URL(request.url).origin;
        return S.json({ ok: true, replaced: true, profile: S.publicProfile(next, { forCohost: false }), url: `${origin}/cohost/?t=${token}` });
      }
      return S.json({ ok: false, error: "Unknown action" }, 400);
    }
  }

  if (op === "cohost-token" && request.method === "POST") {
    const action = String((b && b.action) || "status");
    if (action === "revoke") {
      const dummy = await S.sha256hex("revoked-" + crypto.randomUUID() + crypto.randomUUID());
      await S.setSetting(env, "staff_cohost_token_hash", dummy);
      await S.audit(env, "danny", "admin", "revoke-cohost", "");
      return S.json({ ok: true, revoked: true });
    }
    if (action === "regenerate") {
      const token = freshToken();
      await S.saveTokenHash(env, "staff_cohost_token_hash", token);
      await S.audit(env, "danny", "admin", "regenerate-cohost", "");
      const origin = (env.SHOW_ORIGIN || "").replace(/\/$/, "") || new URL(request.url).origin;
      return S.json({ ok: true, regenerated: true, url: `${origin}/cohost/?t=${token}` });
    }
    const has = !!(await S.getSetting(env, "staff_cohost_token_hash", ""));
    return S.json({ ok: true, has_token: has, cohost_name: profile.display_name });
  }
  return null;
}

function freshToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function jsonLit(s) {
  return JSON.stringify(String(s ?? ""));
}

export { freshToken };
