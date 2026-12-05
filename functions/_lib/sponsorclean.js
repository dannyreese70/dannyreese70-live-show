// Automatic cleaning for show sponsor names and on-air messages.

// Shared on-air text checks and automatic cleaning for show sponsorships.
// Word list is a curated subset of common free profanity/slur lists (plus radio-claim patterns).
const WORDS = ["fuck", "fucker", "fuckers", "fuckin", "fucking", "fucked", "fucks", "motherfucker", "motherfuckers", "motherfucking", "shit", "shits", "shitty", "shitting", "bullshit", "asshole", "assholes", "arsehole", "arseholes", "bitch", "bitches", "bitchy", "cunt", "cunts", "dick", "dicks", "dickhead", "dickheads", "cock", "cocks", "cocksucker", "cocksuckers", "pussy", "pussies", "piss", "pissed", "pissing", "bastard", "bastards", "whore", "whores", "slut", "sluts", "twat", "twats", "wank", "wanker", "wankers", "wanking", "bollocks", "bugger", "ass", "asses", "arse", "tits", "tit", "titties", "titty", "boob", "boobs", "boobies", "fag", "fags", "faggot", "faggots", "fck", "fuk", "fvck", "fcker", "fuking", "shiit", "porn", "porno", "pornography", "penis", "vagina", "clit", "clitoris", "dildo", "dildos", "blowjob", "handjob", "rimjob", "footjob", "gangbang", "horny", "orgasm", "orgasms", "orgy", "orgies", "masturbate", "masturbating", "masturbation", "rapist", "rape", "raping", "raped", "nude", "nudes", "nudity", "xxx", "milf", "hentai", "cum", "cumming", "cumshot", "jizz", "sexy", "sex", "sexual", "hooker", "hookers", "prostitutes", "prostitute", "erotic", "intercourse", "genitals", "bondage", "camgirl", "onlyfans", "nsfw", "anal", "butthole", "blowjobs", "handjobs", "felch", "felatio", "fellatio", "cunnilingus", "jerkoff", "jackoff", "bareback", "creampie", "bukkake", "bestiality", "nigger", "niggers", "nigga", "niggas", "negro", "kike", "kikes", "spic", "spics", "chink", "chinks", "gook", "gooks", "wetback", "wetbacks", "raghead", "ragheads", "beaner", "beaners", "coon", "coons", "darkie", "darkies", "paki", "pakis", "slanteye", "tranny", "trannies", "retard", "retarded", "retards", "nazi", "nazis", "neonazi", "towelhead", "towelheads", "honkey", "honky", "jigaboo", "jiggaboo", "spastic", "cripple", "cripples", "mong", "kyke"];
const PHRASES = ["blow job", "hand job", "foot job", "rim job", "gang bang", "deep throat", "dry hump", "golden shower", "jack off", "jerk off", "ball sucking", "eat my ass", "white power", "heil hitler", "kill yourself", "kill all", "gas the", "how to kill", "how to murder", "child porn", "child sex", "teen sex", "barely legal", "happy ending", "make me come", "go to hell", "piece of shit", "son of a bitch"];
const FRIEND_NAME = "a friend of the show";
const DEFAULT_SPOT = (name) => "This show is brought to you by " + name + ". Thanks for supporting independent artists.";

const LEET2 = { a: "[a4@àáâä]", e: "[e3éèê]", i: "[i1!|í]", o: "[o0óòôö]", s: "[s$5z]", t: "[t7+]", b: "[b8]", g: "[g9]" };

const PHONE = /\b(?:\+?1[\s.-]?)?(?:\(?\d{3}\)?[\s.-]*)\d{3}[\s.-]*\d{4}\b/g;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const URL = /https?:\/\/\S+|www\.\S+|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\.(?:com|net|org|io|co|me|tv|gg|xyz|info|biz|us|uk|app|dev|link|site|online|store|shop|live|club|to|cc|page|bio)\b/gi;
const DOT_TLD = /\bdot\s+(?:com|net|org|io|co)\b/gi;
const FM_AM = /\b\d{2,3}(?:\.\d{1,2})?\s*(?:fm|am)\b|\bon\s+(?:the\s+)?(?:fm|am)(?:\s+radio|\s+dial|\s+station)?\b|\b(?:fm|am)\s+(?:radio|station|airwaves|dial|broadcast)\b|\bover[ -]?the[ -]?air\b|\bterrestrial\s+radio\b|\bbroadcast(?:ing)?\s+(?:on|over)\s+(?:fm|am|the\s+air)\b/gi;

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termRe(term) {
  const parts = [];
  const chars = [...String(term).toLowerCase()];
  let firstInWord = true;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === " ") {
      parts.push("[^a-z0-9]+");
      firstInWord = true;
      continue;
    }
    const cls = LEET2[ch] || ("[" + escapeRe(ch) + "]");
    // First letter of a word must be a letter. Later letters may be masked with * or similar.
    parts.push(firstInWord ? (cls + "+") : ("(?:" + cls + "+|[^a-z0-9]+)"));
    firstInWord = false;
    if (i < chars.length - 1 && chars[i + 1] !== " ") parts.push("[^a-z0-9]*");
  }
  return new RegExp("(?<![a-z0-9])" + parts.join("") + "(?![a-z0-9])", "ig");
}

const WORD_RES = WORDS.map(termRe);
const PHRASE_RES = PHRASES.map(termRe);

function tidy(s) {
  return String(s || "")
    .replace(/[\u0000-\u001f<>]/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,.;:!?]){2,}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function letterCount(s) {
  return (String(s || "").match(/[A-Za-z]/g) || []).length;
}

function wordCount(s) {
  return (String(s || "").trim().match(/[A-Za-z0-9']+/) ? String(s).trim().split(/\s+/).filter(Boolean).length : 0);
}

function findPhones(s) { return [...String(s || "").matchAll(PHONE)].map((m) => m[0]); }
function findEmails(s) { return [...String(s || "").matchAll(EMAIL)].map((m) => m[0]); }
function findUrls(s) {
  const out = [...String(s || "").matchAll(URL)].map((m) => m[0]);
  const dots = [...String(s || "").matchAll(DOT_TLD)].map((m) => m[0]);
  return out.concat(dots);
}
function findFmAm(s) { return [...String(s || "").matchAll(FM_AM)].map((m) => m[0]); }
function findBadWords(s) {
  const hits = [];
  for (const re of WORD_RES.concat(PHRASE_RES)) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(String(s || "")))) hits.push(m[0]);
  }
  return hits;
}

function issues(name, message) {
  const spoken = tidy(name) + " " + tidy(message);
  const reasons = [];
  if (findPhones(spoken).length) reasons.push("phone");
  if (findEmails(spoken).length || findUrls(spoken).length) reasons.push("link");
  if (findFmAm(spoken).length) reasons.push("radio");
  if (findBadWords(spoken).length) reasons.push("language");
  return reasons;
}

const FRIENDLY = {
  phone: "Please don't include a phone number in the sponsor name or the on-air message. Take it out and try again.",
  link: "Please don't include a website, email, or link in the sponsor name or the on-air message. Take it out and try again.",
  radio: "This is live internet radio, streaming worldwide. Please don't call it FM, AM, or over-the-air radio.",
  language: "Please keep the on-air name and message clean — no cursing, slurs, or sexual content. Fix the wording and try again.",
};

function validate(name, message) {
  const n = tidy(name);
  const msg = tidy(message);
  if (!n) return { ok: false, error: "Enter the sponsor name as it should be said on the air.", reasons: ["missing"] };
  if (!msg) return { ok: false, error: "Enter a short message to say on the air.", reasons: ["missing"] };
  const reasons = issues(n, msg);
  if (reasons.length) return { ok: false, error: FRIENDLY[reasons[0]] || FRIENDLY.language, reasons };
  return { ok: true, error: "", reasons: [], name: n, message: msg };
}

function stripMatches(s, regexes) {
  let out = String(s || "");
  for (const re of regexes) {
    const r = new RegExp(re.source, re.flags);
    out = out.replace(r, " ");
  }
  return tidy(out);
}

function cleanOne(s) {
  let out = String(s || "");
  out = stripMatches(out, [PHONE, EMAIL, URL, DOT_TLD, FM_AM]);
  out = stripMatches(out, WORD_RES.concat(PHRASE_RES));
  return tidy(out);
}

function stillBad(s) {
  return issues("", s).length > 0;
}

function nameOk(n) {
  return n && letterCount(n) >= 2 && !stillBad(n);
}

function messageOk(m) {
  return m && letterCount(m) >= 16 && wordCount(m) >= 3 && !stillBad(m);
}

function clean(name, message) {
  const rawName = tidy(name);
  const rawMsg = tidy(message);
  const notes = [];
  let n = cleanOne(rawName);
  let m = cleanOne(rawMsg);
  if (n !== rawName) notes.push("name");
  if (m !== rawMsg) notes.push("message");
  let usedFriend = false;
  let usedDefault = false;
  if (!nameOk(n)) {
    n = FRIEND_NAME;
    usedFriend = true;
    if (rawName) notes.push("name");
  }
  if (!messageOk(m)) {
    m = DEFAULT_SPOT(n);
    usedDefault = true;
    if (rawMsg) notes.push("message");
  }
  const cleaned = notes.length > 0 || usedFriend || usedDefault || n !== rawName || m !== rawMsg;
  return { name: n, message: m, cleaned, usedFriend, usedDefault, notes: [...new Set(notes)], originalName: rawName, originalMessage: rawMsg };
}

export { validate, clean, issues, tidy, FRIEND_NAME, DEFAULT_SPOT, findBadWords, findPhones, findUrls, findEmails, findFmAm };
