// Used when env.CHAT_STAFF === "1" or STAFF_PREVIEW === "1". Production sets CHAT_STAFF=1 with STAFF_SECRET.
import { readStaffSession, badgeFor, displayNameFor, HOST_NAME, HOST_BADGE, COHOST_BADGE } from "../functions/_lib/staff.js";

export function staffOn(env) {
  return String(env && (env.CHAT_STAFF || env.STAFF_PREVIEW)) === "1";
}

export async function staffFromRequest(env, request) {
  if (!staffOn(env)) return null;
  try { return await readStaffSession(env, request); } catch (e) { return null; }
}

export function attachStaff(a, session, name) {
  if (!session) return a;
  a.staff = session.role;
  a.actor = session.actor;
  a.staffName = displayNameFor(session.role, name);
  a.staffBadge = badgeFor(session.role);
  return a;
}

export function staffChatFields(a) {
  const role = a && a.staff === "view_meg" ? "cohost" : (a && a.staff) || "";
  return {
    role,
    badge: a && a.staffBadge ? a.staffBadge : (role === "host" ? HOST_BADGE : role === "cohost" ? COHOST_BADGE : ""),
    nick: role === "host" ? HOST_NAME : (a && a.staffName) || "",
  };
}

export { HOST_NAME, HOST_BADGE, COHOST_BADGE };
