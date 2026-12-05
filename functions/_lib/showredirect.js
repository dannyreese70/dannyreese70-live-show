// The show lives only on liveonairradiomusicreview.com. This site never serves show pages: anyone who lands on one of
// these paths directly (dannyreese70.com, pages.dev, previews) is sent there with a 301. Only the show site's own
// proxy Worker, which presents the shared key, gets the page.
const NEW = "https://liveonairradiomusicreview.com";
const MAP = { "/show": "/", "/show/": "/", "/show/submit": "/submit/", "/show/submit/": "/submit/", "/show/coaching": "/coaching/", "/show/coaching/": "/coaching/", "/show/terms": "/terms/", "/show/terms/": "/terms/", "/show/thanks": "/thanks/", "/show/thanks/": "/thanks/", "/votelive": "/vote/", "/votelive/": "/vote/" };
export async function onRequest(context) {
  const env = context.env || {};
  // Preview-only: STAFF_PREVIEW=1 skips the redirect so preview can serve /show/ for testing.
  // Production must not set STAFF_PREVIEW. CHAT_STAFF=1 on production does not skip this redirect.
  if (String(env.STAFF_PREVIEW) === "1") return context.next();
  const key = env.SHOW_TICK_KEY;
  if (key && context.request.headers.get("x-show-proxy") === key) return context.next();
  const u = new URL(context.request.url);
  const to = MAP[u.pathname] || (u.pathname.startsWith("/show/host/") ? u.pathname : "/");
  return new Response(null, { status: 301, headers: { Location: NEW + to + u.search, "Cache-Control": "public, max-age=300" } });
}
