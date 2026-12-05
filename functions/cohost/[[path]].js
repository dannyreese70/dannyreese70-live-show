// /cohost/ requires a co-host or admin-view session. Gated by staffEnabled.
import { staffEnabled, readStaffSession, cookieHeader, viewCookieHeader, VIEW_MAX_AGE, makeStaffSession, loginWithToken, parseSessionToken, audit, ensureStaff } from "../_lib/staff.js";
import { cohostPage } from "../_lib/dashui.js";

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const host = (url.hostname || "").toLowerCase();
  // The desk lives only on the music review site. Old dannyreese70.com sign-in links still work.
  if (host === "dannyreese70.com" || host === "www.dannyreese70.com") {
    return Response.redirect("https://liveonairradiomusicreview.com" + url.pathname + url.search, 302);
  }
  if (!staffEnabled(env)) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  await ensureStaff(env);
  const t = (url.searchParams.get("t") || url.searchParams.get("staff") || "").trim();
  if (t) {
    const role = await loginWithToken(env, t);
    if (!role) return new Response("That sign-in link is not valid.", { status: 403, headers: { "content-type": "text/plain;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    if (role !== "cohost" && role !== "view_meg") {
      return new Response("This page is for the co-host desk.", { status: 403, headers: { "content-type": "text/plain;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }
    url.searchParams.delete("t");
    url.searchParams.delete("staff");
    const dest = url.pathname + (url.searchParams.toString() ? "?" + url.searchParams.toString() : "");
    if (role === "view_meg") {
      const tok = await makeStaffSession(env, "view_meg", 2);
      await audit(env, "danny", "view_meg", "login", "cohost-page-view");
      return new Response(null, { status: 303, headers: { location: dest, "cache-control": "no-store", "x-robots-tag": "noindex", "set-cookie": viewCookieHeader(tok, VIEW_MAX_AGE) } });
    }
    const tok = await makeStaffSession(env, role);
    await audit(env, "meg", "cohost", "login", "cohost-page");
    return new Response(null, { status: 303, headers: { location: dest, "cache-control": "no-store", "x-robots-tag": "noindex", "set-cookie": cookieHeader(tok, 12 * 3600) } });
  }
  if (url.searchParams.get("exitview") === "1") {
    url.searchParams.delete("exitview");
    return new Response(null, { status: 303, headers: { location: "https://liveonairradiomusicreview.com/", "cache-control": "no-store", "x-robots-tag": "noindex", "set-cookie": viewCookieHeader("", 0) } });
  }
  const sq = (url.searchParams.get("s") || "").trim();
  if (sq) {
    const vs = await parseSessionToken(env, sq);
    url.searchParams.delete("s");
    if (vs && vs.role === "view_meg") {
      const age = Math.max(60, Math.min(VIEW_MAX_AGE, Math.floor((vs.exp - Date.now()) / 1000)));
      return new Response(null, { status: 303, headers: { location: url.pathname, "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "set-cookie": viewCookieHeader(sq, age) } });
    }
  }
  const session = await readStaffSession(env, request);
  if (!session || (session.role !== "cohost" && session.role !== "view_meg")) {
    return new Response("Sign in with your private co-host link to open this page.", { status: 401, headers: { "content-type": "text/plain;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  }
  return new Response(cohostPage(), { headers: { "content-type": "text/html;charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow", "x-frame-options": "DENY", "referrer-policy": "no-referrer" } });
}
