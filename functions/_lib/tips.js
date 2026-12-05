// Listener tips for the live show. Split 50/50 with Meg, separate from her 1/3 share.
import { json, rid, cleanText, emailOk, showBase } from "./showcfg.js";
import { createLink } from "./showsq.js";
import { mailSaleToDanny } from "./showmail.js";

export const TIP_PRESETS_CENTS = [200, 500, 1000, 2000];
export const TIP_MIN_CENTS = 100;
export const TIP_MAX_CENTS = 50000;
export const TIP_FEE_RATE = 0.05;
export const TIP_FEE_MIN_CENTS = 99;
export const TIP_FEE_MAX_CENTS = 499;
export const TIP_MSG_MAX = 160;

// PayPal US -> Canada Friends & Family: 5% per transfer, min $0.99, max $4.99.
// Never more than the amount being sent, so a small balance cannot go negative.
export function paypalSendFeeCents(amountCents) {
  const amt = Math.max(0, Math.floor(+amountCents || 0));
  if (amt <= 0) return 0;
  const raw = Math.round(amt * TIP_FEE_RATE);
  const fee = Math.min(TIP_FEE_MAX_CENTS, Math.max(TIP_FEE_MIN_CENTS, raw));
  return Math.min(fee, amt);
}

export function parseTipCents(body) {
  const b = body || {};
  let cents = null;
  if (b.cents != null && String(b.cents).toLowerCase() !== "custom") {
    cents = Math.round(Number(b.cents));
  } else if (b.custom_cents != null && b.custom_cents !== "") {
    cents = Math.round(Number(b.custom_cents));
  } else if (b.custom != null && b.custom !== "") {
    cents = Math.round(Number(b.custom) * 100);
  } else if (b.amount != null && b.amount !== "") {
    cents = Math.round(Number(b.amount) * 100);
  }
  if (!Number.isFinite(cents) || cents < TIP_MIN_CENTS || cents > TIP_MAX_CENTS) return null;
  return cents;
}

// sentCents = money actually sent to Meg. feePaidCents = fees already taken on past tip payouts.
// Applied against her half so a payout settles both what she received and the send fee.
export function tipShareFromTotals(tipsTotalCents, sentCents, feePaidCents) {
  const total = Math.max(0, Math.floor(+tipsTotalCents || 0));
  const share = Math.floor(total / 2);
  const sent = Math.max(0, Math.floor(+sentCents || 0));
  const feesAlready = Math.max(0, Math.floor(+feePaidCents || 0));
  const unpaid = Math.max(0, share - sent - feesAlready);
  const fee = paypalSendFeeCents(unpaid);
  const owed = Math.max(0, unpaid - fee);
  return {
    tips_total_cents: total,
    tip_share_cents: share,
    tip_fee_cents: fee,
    tip_paid_cents: sent,
    tip_owed_cents: owed,
  };
}

export function publicTipView(sum, history) {
  return {
    total_cents: sum.tips_total_cents,
    share_cents: sum.tip_share_cents,
    fee_cents: sum.tip_fee_cents,
    paid_cents: sum.tip_paid_cents,
    owed_cents: sum.tip_owed_cents,
    history: (history || []).map((r) => ({
      id: r.id,
      amount_cents: r.amount_cents,
      fee_cents: r.fee_cents || 0,
      paid_ms: r.paid_ms,
    })),
  };
}

export async function ensureTipTables(env) {
  if (!env || !env.SHOWDB) return;
  try {
    await env.SHOWDB.prepare(
      "CREATE TABLE IF NOT EXISTS meg_tip_payouts (id TEXT PRIMARY KEY, amount_cents INTEGER NOT NULL, fee_cents INTEGER NOT NULL DEFAULT 0, paid_ms INTEGER NOT NULL, method TEXT, handle TEXT, note TEXT, by_who TEXT)"
    ).run();
  } catch (e) {}
}

export async function paidTipsTotalCents(env) {
  const row = await env.SHOWDB.prepare(
    "SELECT COALESCE(SUM(cents),0) cents FROM orders WHERE status='paid' AND kind='tip' AND (sq_order_id IS NULL OR sq_order_id NOT LIKE 'TEST-%')"
  ).first();
  return (row && +row.cents) || 0;
}

export async function tipPayoutSums(env) {
  try {
    const row = await env.SHOWDB.prepare(
      "SELECT COALESCE(SUM(amount_cents),0) sent, COALESCE(SUM(fee_cents),0) fees FROM meg_tip_payouts"
    ).first();
    return { sent: (row && +row.sent) || 0, fees: (row && +row.fees) || 0 };
  } catch (e) {
    return { sent: 0, fees: 0 };
  }
}

export async function tipPayoutHistory(env) {
  try {
    return (await env.SHOWDB.prepare(
      "SELECT id,amount_cents,fee_cents,paid_ms FROM meg_tip_payouts ORDER BY paid_ms DESC LIMIT 50"
    ).all()).results || [];
  } catch (e) {
    return [];
  }
}

export async function tipShareSummary(env) {
  await ensureTipTables(env);
  const total = await paidTipsTotalCents(env);
  const sums = await tipPayoutSums(env);
  return tipShareFromTotals(total, sums.sent, sums.fees);
}

export async function handleTipCheckout(env, request) {
  await ensureTipTables(env);
  let b = {};
  const ct = (request.headers.get("content-type") || "");
  try {
    if (ct.includes("application/json")) b = await request.json();
    else {
      const f = await request.formData();
      b = Object.fromEntries([...f.keys()].map((k) => [k, f.get(k)]));
    }
  } catch (e) {
    return json({ ok: false, error: "Please try again." }, 400);
  }
  if (b.hp_website || b.company) return json({ ok: true, pay_url: "/" });
  const cents = parseTipCents(b);
  if (cents == null) return json({ ok: false, error: "Pick a tip from $1 to $500." }, 400);
  const name = cleanText(b.name, 80);
  const message = cleanText(b.message || b.note, TIP_MSG_MAX);
  let email = String(b.email || "").trim().toLowerCase();
  if (email && !emailOk(email)) return json({ ok: false, error: "Enter a valid email, or leave it blank." }, 400);
  if (!email) email = "";
  const now = Date.now();
  const ord = "ORD" + rid(8);
  const answers = { name, message, source: "tip" };
  await env.SHOWDB.prepare(
    "INSERT INTO orders(id,kind,product,cents,email,name,sub_id,answers,status,created_ms) VALUES(?,?,?,?,?,?,?,?,'pending',?)"
  ).bind(ord, "tip", "tip", cents, email, name || "A listener", null, JSON.stringify(answers), now).run();
  const origin = showBase(env);
  const thanks = `${origin}/thanks/?o=${ord}`;
  const label = "LIVE ON AIR Radio Music Review: Tip the Hosts";
  try {
    const link = await createLink(env, { ref: ord, name: label, cents, email, redirect: thanks });
    await env.SHOWDB.prepare("UPDATE orders SET pay_url=?, sq_order_id=? WHERE id=?").bind(link.url, link.sq_order_id, ord).run();
    return json({ ok: true, pay_url: link.url, order: ord, cents });
  } catch (e) {
    await env.SHOWDB.prepare("DELETE FROM orders WHERE id=?").bind(ord).run();
    return json({ ok: false, error: "Payment is not available right now. Please try again in a few minutes." }, 502);
  }
}

export async function mailTipToDanny(env, orderRow) {
  const who = orderRow.name && orderRow.name !== "A listener" ? orderRow.name : (orderRow.email || "A listener");
  await mailSaleToDanny(env, "Tip the Hosts", who, orderRow.cents);
}
