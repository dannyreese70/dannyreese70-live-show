import { COACH, cleanText } from "./showcfg.js";

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const num = (v, lo, hi) => (typeof v === "number" && isFinite(v) && v >= lo && v <= hi ? v : null);
export function cleanAnalysis(a, serverDur) {
  if (!a || typeof a !== "object") return serverDur ? { duration: serverDur } : null;
  const o = { duration: num(a.duration, 1, 900) ?? serverDur ?? null, rms: num(a.rms, -90, 0), peak: num(a.peak, -90, 6), tempo: num(a.tempo, 40, 220), tempoConf: num(a.tempoConf, 0, 1), range: num(a.range, 0, 60), clip: num(a.clip, 0, 1), lead: num(a.lead, 0, 120), tail: num(a.tail, 0, 120), channels: num(a.channels, 1, 8) };
  return o;
}
// Plain facts + rule-based observations from measured numbers only.
export function facts(a, dur) {
  const f = [], tips = [];
  const d = (a && a.duration) || dur;
  if (d) {
    f.push(`Length: ${mmss(d)}`);
    if (d > 300) tips.push(`At ${mmss(d)}, the song runs long for a first listen. Many listeners decide in the first 30 seconds, so consider a tighter intro and trimming repeats.`);
    else if (d < 100) tips.push(`At ${mmss(d)}, the song is short. That works for quick clips, but make sure it feels complete.`);
    else tips.push(`At ${mmss(d)}, the length sits in the range most playlists and radio shows are comfortable with.`);
  }
  if (a) {
    if (a.lead != null && a.lead > 3) tips.push(`There is about ${a.lead.toFixed(1)} seconds of near-silence at the start. Trim it so listeners hear music right away.`);
    if (a.tail != null && a.tail > 6) tips.push(`There is about ${a.tail.toFixed(0)} seconds of near-silence at the end. A cleaner ending helps.`);
    if (a.tempo) f.push(`Estimated tempo: about ${Math.round(a.tempo)} BPM (an estimate; it could read as half or double time)`);
    if (a.rms != null) {
      f.push(`Average level: ${a.rms.toFixed(1)} dBFS (RMS)`);
      if (a.rms > -9) tips.push(`The average level is very hot (${a.rms.toFixed(1)} dBFS). Streaming services turn loud songs down, so extra loudness can cost punch. Consider backing off the limiter.`);
      else if (a.rms < -20) tips.push(`The average level is quiet (${a.rms.toFixed(1)} dBFS). It may sound softer than other songs on a playlist. Consider raising the overall level in the master.`);
      else tips.push(`The average level (${a.rms.toFixed(1)} dBFS) is in a healthy range for streaming and radio.`);
    }
    if (a.peak != null) { f.push(`Peak level: ${a.peak.toFixed(1)} dBFS`); if (a.peak > -0.3) tips.push(`Peaks reach ${a.peak.toFixed(1)} dBFS. Leave about 1 dB of headroom to avoid distortion when the file is converted.`); }
    if (a.clip != null && a.clip > 0.0005) tips.push(`Some samples are clipped (about ${(a.clip * 100).toFixed(2)}% of the file). That can sound harsh; re-export with more headroom.`);
    if (a.range != null) {
      f.push(`Loudness range (quiet to loud passages): about ${a.range.toFixed(1)} dB`);
      if (a.range < 4) tips.push(`The loudness range is narrow (${a.range.toFixed(1)} dB), so the song may feel flat. Letting verses breathe and choruses lift can add energy.`);
      else if (a.range > 12) tips.push(`The loudness range is wide (${a.range.toFixed(1)} dB). Quiet parts may get lost in a car or on a phone speaker.`);
    }
  }
  return { facts: f, tips };
}

async function llm(env, system, user, max = 1400) {
  if (!env.AI) return null;
  for (const model of ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/meta/llama-3.1-8b-instruct"]) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: max, temperature: 0.6 });
      const t = String((r && (r.response || r.result)) || "").trim();
      if (t.length > 200) return t;
    } catch (e) {}
  }
  return null;
}
const SYS = `You write coaching notes for independent musicians for the DANNYREESE70 Music Review Show, a small show run by a Texas songwriter. Rules: Use ONLY the facts supplied. You have NOT heard the song: never describe the sound, lyrics, voice, instruments, mix quality, or the artist's background beyond what the facts say. Never claim to have listened. Never invent statistics, names, places, achievements, follower counts, or promises of results. Be warm, honest, practical, and encouraging; never insulting. Plain text with short headings starting with ## and bullet lines starting with "- ". Do not mention software, automation, or technology tools used to write this. Do not mention DistroKid or any music distributor by name. No first-person claims like "I listened". Write in a friendly, direct voice, speaking to the artist as "you".`;

function brief(o) {
  const A = o.answers || {};
  return [`Artist: ${o.artist}`, `Song: ${o.title || "(none given)"}`, `Genre (artist's words): ${cleanText(A.genre, 80) || "not given"}`, `Goals (artist's words): ${cleanText(A.goals, 400) || "not given"}`, `What they want feedback on: ${cleanText(A.feedback, 400) || "not given"}`, `Anything else they said: ${cleanText(A.extra, 400) || "none"}`].join("\n");
}
const PLAYBOOK = `Safe, free promo ideas you may recommend (pick what fits the genre and goals; do not invent specifics): short vertical video clips of the hook on TikTok, Instagram Reels and YouTube Shorts; posting the full song on YouTube with a good thumbnail; submitting to independent playlist curators who accept submissions (follow each curator's rules, never pay for guaranteed streams); submitting to college, community and internet radio shows that take independent music; local venues, open mics and songwriter nights; collaborating with other artists in the same genre; building an email list or simple link page; asking friends and family to share and save the song in the first week; entering free songwriting contests; asking for honest feedback in genre-specific forums while following their rules; keeping a steady posting schedule (for example 3 short posts a week); the Live On Air Radio Music Review show at liveonairradiomusicreview.com where independent artists get played for the crowd to vote.`;

export async function buildReport(env, o) {
  const p = COACH[o.product] || COACH.check;
  const { facts: ff, tips } = facts(o.analysis, o.duration);
  const factBlock = ff.length ? ff.map((x) => "- " + x).join("\n") : "- (no measurable file details available)";
  const tipBlock = tips.length ? tips.map((x) => "- " + x).join("\n") : "";
  const showLine = o.show ? `\nShow results: played on the show, scored ${o.show.avg.toFixed(1)}/10 from ${o.show.n} votes, ranked #${o.show.rank} of ${o.show.total}.` : "";
  let body = null, kind = o.product;
  if (kind === "bundle") kind = "full";
  if (kind === "check") {
    body = await llm(env, SYS, `Write a QUICK SONG CHECK (about 250 words). Sections: "## What we measured" (brief, from the facts), "## 3 things to try" (3 bullets, grounded in the facts and the artist's goals), "## Your next step" (1-2 sentences).\n\n${brief(o)}\n\nMeasured facts:\n${factBlock}\nObservations already drawn from the numbers:\n${tipBlock}${showLine}`, 700);
  } else if (kind === "full") {
    body = await llm(env, SYS, `Write a FULL REVIEW (about 600-800 words). Sections: "## Your song at a glance", "## What the numbers tell us" (length, tempo, loudness, dynamics; explain what each means for streaming and radio), "## Answering your questions" (respond directly to what the artist asked feedback on, honestly noting what can only be judged by ear), "## Fitting your goals" , "## Ten-day action list" (6-8 bullets), "## Final word". Be specific to the facts.\n\n${brief(o)}\n\nMeasured facts:\n${factBlock}\nObservations drawn from the numbers:\n${tipBlock}${showLine}\n\nPromo ideas you may draw on:\n${PLAYBOOK}`, 1800);
  } else if (kind === "plan") {
    body = await llm(env, SYS, `Write a GET HEARD PLAN: a written 30-day promo plan (about 700-900 words). Sections: "## Where you are starting" (from their answers only), "## Week 1", "## Week 2", "## Week 3", "## Week 4" (each 3-5 concrete bullets with free actions), "## Habits to keep", "## How to measure progress" (suggest simple counts they track themselves; promise no results). Match the genre and goals they gave; if they gave little, say so and keep it general.\n\n${brief(o)}\n\nPromo ideas you may draw on:\n${PLAYBOOK}`, 2000);
  }
  let fallback = false;
  if (!body) {
    fallback = true;
    body = `## What we measured\n${factBlock}\n\n## Notes from the numbers\n${tipBlock || "- Your file details were not available, so these notes are based on your answers."}\n\n## Your goals\n${cleanText(o.answers && o.answers.goals, 400) || "You did not list a goal; tell us what you are aiming for and we will tailor the next note."}\n\n## Next steps\n- Post a 15-30 second clip of your hook on TikTok, Reels and Shorts this week.\n- Submit the song to the nightly Live On Air Radio Music Review show at liveonairradiomusicreview.com and ask friends to vote.\n- Send the song to a few independent playlist curators and community radio shows that accept submissions, following each one's rules.`;
  }
  const intro = `${p.name} for ${o.artist}${o.title ? " – " + o.title : ""}`;
  const text = `${intro}\n\n${body}\n\n## A note on this ${p.name.includes("Plan") ? "plan" : "review"}\nThis is based on the details you gave us and, where available, measurable facts about your audio file (length, tempo estimate and loudness). It is a coaching starting point, not a guarantee of results. Questions? Just reply to this email.\n\n— DANNYREESE70`;
  return { text, fallback };
}
