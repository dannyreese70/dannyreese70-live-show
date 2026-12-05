const COOKIE = "__Host-dr70adm";
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8)));
function eq(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i]; return r === 0; }
async function hmac(env, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(msg))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
}
export async function validSession(env, req) {
  const m = (req.headers.get("cookie") || "").match(new RegExp(COOKIE + "=([^;]+)"));
  if (!m || !env.SESSION_KEY) return false;
  const [u, exp, sig] = m[1].split("."); if (u !== "danny" || +exp < Date.now()) return false;
  return eq(enc.encode(sig || ""), enc.encode(await hmac(env, u + "." + exp)));
}
export function adminKeyOk(env, req, body) {
  const u = new URL(req.url);
  const k = u.searchParams.get("k") || (body && body.k) || req.headers.get("x-admin-key") || "";
  return !!(env.ADMIN_KEY && k && k === env.ADMIN_KEY);
}
