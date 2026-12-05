import { BRAND, TAGLINE, FROM_EMAIL, FROM_NAME, SHOW_NAME, getSetting, DANNY, SITE, esc, fmtTime, TIERS, money } from "./showcfg.js";
export async function radioLive(env) { const ts = parseInt(await getSetting(env, "radio_live_ms", "0"), 10) || 0; return ts > 0 && Date.now() - ts < 30000; }
export const RADIO_LISTEN = "https://free.my-control-panel.eu/public/free_live_on_air_radio_music_review_24c66";
const radioBlurb = (onAir) => onAir
  ? `<p>📻 Your song also plays live on <b>LIVE ON AIR RADIO MUSIC REVIEW</b> radio right now. Listen at <a href="${RADIO_LISTEN}">the station page</a>.</p>${btn(RADIO_LISTEN, "Listen on the radio")}`
  : "";

export async function mailStatus(env, { to, subject, html, text, bcc, replyTo }) {
  let status = "skipped (no BREVO_API_KEY)";
  let fromName = FROM_NAME;
  try { const n = await getSetting(env, "show_name", ""); if (n) { html = html.split(SHOW_NAME).join(n); if (text) text = text.split(SHOW_NAME).join(n); subject = subject.split(SHOW_NAME).join(n); } } catch (e) {}
  try {
    if (env.BREVO_API_KEY) {
      const body = { sender: { name: fromName, email: FROM_EMAIL }, to: [{ email: to }], subject, htmlContent: html, textContent: text || html.replace(/<[^>]+>/g, " ") };
      if (bcc) body.bcc = [{ email: bcc }];
      if (replyTo) body.replyTo = { email: replyTo };
      const r = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "content-type": "application/json", accept: "application/json", "api-key": env.BREVO_API_KEY }, body: JSON.stringify(body) });
      status = r.ok ? "sent" : "error " + r.status + " " + (await r.text().catch(() => "")).slice(0, 150);
    }
  } catch (e) { status = "error " + String(e).slice(0, 120); }
  try { await env.SHOWDB.prepare("INSERT INTO mail_log(ts,to_addr,subject,status,body) VALUES(?,?,?,?,?)").bind(Date.now(), to, subject, status, (text || html).slice(0, 6000)).run(); } catch (e) {}
  return status;
}
export async function sendMail(env, opts) {
  const status = await mailStatus(env, opts);
  return status === "sent" || status.startsWith("skipped");
}

export const wrap = (inner) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#222;max-width:620px"><div style="background:#111;color:#ff3b30;padding:14px 18px 2px;font-size:24px;font-weight:bold;letter-spacing:2px">${BRAND}</div><div style="background:#111;color:#ffc107;padding:0 18px 4px;font-size:15px;font-weight:bold">${SHOW_NAME}</div><div style="background:#111;color:#f2efe9;padding:0 18px 12px;font-size:13px">${TAGLINE}</div><div style="padding:16px 18px">${inner}</div><div style="padding:10px 18px;font-size:12px;color:#666">DANNYREESE70 · Texas truck driver &amp; songwriter · <a href="${SITE}/">liveonairradiomusicreview.com</a> · <a href="${SITE}/terms/">Terms</a></div></div>`;
const btn = (href, label) => `<p><a href="${href}" style="background:#ffc107;color:#000;padding:12px 18px;text-decoration:none;font-weight:bold;border-radius:6px;display:inline-block">${esc(label)}</a></p>`;
const statusUrl = (sub) => `${SITE}/thanks/?id=${sub.id}&t=${sub.token}`;

export async function mailConfirm(env, sub, showTimeLabel, slot = "") {
  const paid = sub.tier !== "free";
  const onAir = await radioLive(env);
  const html = wrap(`<p>Hi ${esc(sub.artist)},</p><p>We got your song <b>${esc(sub.title)}</b>. ${slot ? "<b>" + esc(slot) + "</b>" : "You are in the queue for the nightly show (" + esc(showTimeLabel) + ")."}</p>
<p>Your spot: <b>${esc(TIERS[sub.tier].name)}</b>.${paid ? "" : " Want to be played sooner? You can upgrade any time, even while the show is live:"}</p>${paid ? "" : btn(statusUrl(sub), "Cut the line (from $10)")}
<p>Songs are played in order: Super Cut the Line first, then Cut the Line, then the free queue. We email you again with your results after the show.</p>${radioBlurb(onAir)}`);
  return sendMail(env, { to: sub.email, subject: `Got your song: ${sub.title}`, html });
}
export async function mailPaid(env, sub, showTimeLabel, slot = "") {
  const onAir = await radioLive(env);
  const html = wrap(`<p>Hi ${esc(sub.artist)},</p><p>Thank you! Your payment came through. <b>${esc(sub.title)}</b> is now <b>${esc(TIERS[sub.tier].name)}</b> and moved up the queue.</p><p>${slot ? "<b>" + esc(slot) + "</b>" : "The show airs at " + esc(showTimeLabel) + "."}</p>${radioBlurb(onAir)}${btn(statusUrl(sub), "See your spot")}`);
  return sendMail(env, { to: sub.email, subject: `You moved up: ${TIERS[sub.tier].name}`, html, bcc: (env && env.DANNY_EMAIL) || DANNY });
}
export async function mailReminder(env, sub, show, pos, total) {
  const onAir = await radioLive(env);
  const html = wrap(`<p>Hi ${esc(sub.artist)},</p><p><span style="background:#d00;color:#fff;padding:2px 8px;border-radius:4px;font-weight:bold">● LIVE ON AIR</span> <b>You're on tonight!</b> <b>${esc(sub.title)}</b> is spot <b>${pos} of ${total}</b> on the lineup.</p><p>${Date.now() >= show.start_ms ? "The show is <b>LIVE right now</b>." : "The show starts <b>" + esc(fmtTime(show.start_ms)) + "</b>."} Tell your friends to tune in and vote: the more people listening, the better.</p>${radioBlurb(onAir)}${btn(SITE + "/", "Open the show page")}<p>Share this link: ${SITE}/</p>`);
  return sendMail(env, { to: sub.email, subject: `You're on tonight: ${sub.title}`, html });
}
export async function mailResults(env, sub, res) {
  const lines = res.n ? `<p>The crowd gave <b>${esc(sub.title)}</b> an average of <b>${res.avg.toFixed(1)} out of 10</b> from <b>${res.n}</b> vote${res.n === 1 ? "" : "s"}. You placed <b>#${res.rank}</b> of ${res.total} songs tonight.</p>` : `<p><b>${esc(sub.title)}</b> played tonight, but no votes were cast on it this time. Share the show link with your fans before the next one so they can vote.</p>`;
  const html = wrap(`<p>Hi ${esc(sub.artist)},</p><p>Thanks for being on the show!</p>${lines}<p>Tonight's winner: <b>${esc(res.winner || "—")}</b>. See the full leaderboard on the show page.</p>${btn(SITE + "/", "See the leaderboard")}<p>Want more eyes and ears on your music? <a href="${SITE}/coaching/">Song checks, reviews and promo plans</a> are available.</p>`);
  return sendMail(env, { to: sub.email, subject: `Your results: ${sub.title}`, html });
}
export async function mailOnAir(env, sub) {
  const html = wrap(`<p>Hi ${esc(sub.artist)},</p><p><span style="background:#d00;color:#fff;padding:2px 8px;border-radius:4px;font-weight:bold">● LIVE ON AIR</span> Your song <b>${esc(sub.title)}</b> is playing LIVE on <b>DANNYREESE70 LIVE</b> right now.</p>
<p>Tell your fans to tune in and vote. Voting is open on this first play, and those votes count toward tonight's Top 5.</p>${btn(SITE + "/", "Listen and vote")}
<p>Radio stream: <a href="${RADIO_LISTEN}">the station page</a>.</p>
<p>Thanks for sending it in.</p>`);
  const text = `Hi ${sub.artist},

Your song ${sub.title} is playing LIVE on DANNYREESE70 LIVE right now.

Tell your fans to tune in and vote. Voting is open on this first play, and those votes count toward tonight's Top 5.

Listen and vote: ${SITE}

You can also listen on the radio stream:
${RADIO_LISTEN}

Thanks for sending it in.

Danny
DANNYREESE70`;
  return sendMail(env, { to: sub.email, subject: `Your song is playing LIVE right now: ${sub.title}`, html, text });
}
export async function mailSaleToDanny(env, what, who, cents) {
  const host = (env && env.DANNY_EMAIL) || DANNY;

  return sendMail(env, { to: (env && env.DANNY_EMAIL) || DANNY, subject: `Sale: ${what} ${money(cents)}`, html: wrap(`<p><b>${esc(what)}</b> ${money(cents)} from ${esc(who)}.</p>`) });
}
export const textToHtml = (t) => {
  const out = []; let list = false;
  for (const raw of String(t).split("\n")) {
    const l = raw.trimEnd();
    if (/^\s*[-*•]\s+/.test(l)) { if (!list) { out.push("<ul>"); list = true; } out.push("<li>" + inline(l.replace(/^\s*[-*•]\s+/, "")) + "</li>"); continue; }
    if (list) { out.push("</ul>"); list = false; }
    if (!l.trim()) continue;
    if (/^#{1,3}\s/.test(l)) out.push("<h3 style=\"color:#b8860b;margin:18px 0 4px\">" + inline(l.replace(/^#+\s*/, "")) + "</h3>");
    else out.push("<p>" + inline(l) + "</p>");
  }
  if (list) out.push("</ul>");
  return out.join("\n");
};
const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
