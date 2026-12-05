import {
  isViewContext, mainCookieIsViewMeg, makeStaffSession, parseSessionToken,
  readStaffSession, peekStaffIncludingView, denyCohostAdmin, cookieHeader,
  viewCookieHeader, STAFF_COOKIE, VIEW_COOKIE,
} from "./staff.js";

const env = { CHAT_STAFF: "1", STAFF_SECRET: "unit-test-staff-secret-not-used-in-prod" };
let failed = 0;
function ok(label, cond) {
  if (!cond) { failed++; console.error("FAIL", label); }
  else console.log("ok", label);
}

function req(path, { cookie, cookies, headers, view } = {}) {
  const h = new Headers(headers || {});
  if (view) h.set("x-staff-view", "1");
  const parts = [];
  if (cookie) parts.push(cookie);
  if (cookies) parts.push(...cookies);
  if (parts.length) h.set("cookie", parts.join("; "));
  return new Request("https://liveonairradiomusicreview.com" + path, { headers: h });
}

ok("view context /cohost/", isViewContext(req("/cohost/")));
ok("view context /cohost", isViewContext(req("/cohost")));
ok("view context header", isViewContext(req("/", { view: true })));
ok("view context ws flag", isViewContext(req("/chat/ws?view=1")));
ok("not view: show home", !isViewContext(req("/")));
ok("not view: show chat ws", !isViewContext(req("/chat/ws?c=1")));
ok("not view: admin", !isViewContext(req("/admin/show")));

const hostTok = await makeStaffSession(env, "host", 12);
const coTok = await makeStaffSession(env, "cohost", 12);
const viewTok = await makeStaffSession(env, "view_meg", 2);

ok("parse host", (await parseSessionToken(env, hostTok))?.role === "host");
ok("parse cohost", (await parseSessionToken(env, coTok))?.role === "cohost");
ok("parse view", (await parseSessionToken(env, viewTok))?.role === "view_meg");

const mainViewCookie = `${STAFF_COOKIE}=${viewTok}`;
const viewCookie = `${VIEW_COOKIE}=${viewTok}`;
const mainHost = `${STAFF_COOKIE}=${hostTok}`;
const mainCo = `${STAFF_COOKIE}=${coTok}`;

ok("stale main is view_meg", mainCookieIsViewMeg(req("/", { cookie: mainViewCookie })));
ok("host main is not view_meg", !mainCookieIsViewMeg(req("/", { cookie: mainHost })));

const showWithStale = await readStaffSession(env, req("/", { cookie: mainViewCookie }));
ok("show page ignores view_meg in main cookie", showWithStale === null);

const showWithViewCookie = await readStaffSession(env, req("/", { cookie: viewCookie }));
ok("show page ignores view cookie", showWithViewCookie === null);

const showWithViewQs = await readStaffSession(env, req("/chat/ws?s=" + encodeURIComponent(viewTok)));
ok("show chat ws ignores view token in s=", showWithViewQs === null);

const deskView = await readStaffSession(env, req("/cohost/", { cookie: viewCookie }));
ok("cohost page honors view cookie", deskView && deskView.role === "view_meg");

const deskHeader = await readStaffSession(env, req("/api/show/staff/payouts", { cookies: [viewCookie], view: true }));
ok("dashboard API with x-staff-view honors view cookie", deskHeader && deskHeader.role === "view_meg");

const both = await readStaffSession(env, req("/", { cookies: [mainHost, viewCookie] }));
ok("show page with both cookies stays host", both && both.role === "host");

const bothDesk = await readStaffSession(env, req("/cohost/", { cookies: [mainHost, viewCookie] }));
ok("cohost page with both prefers view_meg", bothDesk && bothDesk.role === "view_meg");

const megShow = await readStaffSession(env, req("/", { cookie: mainCo }));
ok("real cohost still works on the show page", megShow && megShow.role === "cohost");

const peekViewOnShow = await peekStaffIncludingView(env, req("/", { cookie: viewCookie }));
ok("peek still sees view_meg on show (for admin deny)", peekViewOnShow && peekViewOnShow.role === "view_meg");

const denyCo = await denyCohostAdmin(env, req("/api/show/admin/meg-payouts", { cookie: mainCo }));
ok("deny cohost on admin API is 403", denyCo && denyCo.status === 403);

const denyView = await denyCohostAdmin(env, req("/api/show/admin/meg-tip-payouts", { headers: { "x-staff-session": viewTok } }));
ok("deny view_meg on tip-admin API is 403", denyView && denyView.status === 403);

const denyHost = await denyCohostAdmin(env, req("/api/show/admin/queue", { cookie: mainHost }));
ok("host is not denied by cohost gate", denyHost === null);

if (failed) { console.error(failed, "failed"); process.exit(1); }
console.log("staff view-session tests ok");
