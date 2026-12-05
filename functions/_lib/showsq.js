import { getSetting, setSetting, rid } from "./showcfg.js";
const API = "https://connect.squareup.com/v2", VER = "2025-01-23";
async function sq(env, method, path, body) {
  const r = await fetch(API + path, { method, headers: { authorization: "Bearer " + env.SQUARE_TOKEN, "square-version": VER, "content-type": "application/json", accept: "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
export async function locationId(env) {
  let id = await getSetting(env, "sq_location", "");
  if (id) return id;
  const r = await sq(env, "GET", "/locations");
  const list = (r.j.locations || []).filter((l) => l.status === "ACTIVE");
  const loc = list.find((l) => (l.capabilities || []).includes("CREDIT_CARD_PROCESSING")) || list[0];
  if (!loc) throw new Error("no Square location: " + r.status);
  await setSetting(env, "sq_location", loc.id);
  return loc.id;
}
// Creates a one-off Square checkout link for an order row. Returns { url, sq_order_id }.
export async function createLink(env, { ref, name, cents, email, redirect }) {
  if (env.PAY_MODE === "test") return { url: `/api/show/testpay?ord=${encodeURIComponent(ref)}`, sq_order_id: "TEST-" + ref };
  if (!env.SQUARE_TOKEN) throw new Error("payments not configured");
  const loc = await locationId(env);
  const payload = (withEmail) => ({
    idempotency_key: "dr70show-" + ref + "-" + rid(4),
    order: { location_id: loc, reference_id: ref, line_items: [{ name, quantity: "1", base_price_money: { amount: cents, currency: "USD" } }] },
    checkout_options: { redirect_url: redirect, ask_for_shipping_address: false, accepted_payment_methods: { apple_pay: true, google_pay: true, cash_app_pay: true } },
    ...(withEmail && email ? { pre_populated_data: { buyer_email: email } } : {}),
  });
  let r = await sq(env, "POST", "/online-checkout/payment-links", payload(true));
  // Square rejects some addresses in pre_populated_data (for example, example.com). Retry without the prefilled email so checkout still opens.
  if (!r.ok && email) r = await sq(env, "POST", "/online-checkout/payment-links", payload(false));
  if (!r.ok) throw new Error("square " + r.status + " " + JSON.stringify(r.j.errors || r.j).slice(0, 200));
  const link = r.j.payment_link || {};
  if (!link.url) throw new Error("square missing payment_link url");
  return { url: link.url, sq_order_id: link.order_id };
}
// Ask Square whether an order has been paid in full. Returns { paid, payment_id }.
export async function orderPaid(env, sqOrderId, expectCents) {
  if (!env.SQUARE_TOKEN || !sqOrderId || sqOrderId.startsWith("TEST-")) return { paid: false };
  const r = await sq(env, "GET", "/orders/" + encodeURIComponent(sqOrderId));
  const o = r.j.order; if (!o) return { paid: false };
  const total = o.total_money && o.total_money.amount;
  const tenders = o.tenders || [];
  const paid = o.state === "COMPLETED" || (tenders.length && o.net_amount_due_money && o.net_amount_due_money.amount === 0);
  if (!paid || total !== expectCents) return { paid: false };
  return { paid: true, payment_id: (tenders[0] && (tenders[0].payment_id || tenders[0].id)) || sqOrderId };
}

// Admin tool: look up a paid order's Square payment and (optionally) refund it in full.
export async function refundOrder(env, sqOrderId, doRefund, reason) {
  const r = await sq(env, "GET", "/orders/" + encodeURIComponent(sqOrderId));
  const o = r.j.order; if (!o) return { ok: false, error: "order lookup " + r.status };
  const t = (o.tenders || [])[0]; if (!t) return { ok: false, error: "no payment on order", state: o.state };
  const pid = t.payment_id || t.id;
  const pr = await sq(env, "GET", "/payments/" + encodeURIComponent(pid));
  const pay = pr.j.payment || {};
  const info = { ok: true, order_state: o.state, total: o.total_money, payment_id: pid, payment_status: pay.status, payment_created_at: pay.created_at, payment_updated_at: pay.updated_at, refunded_money: pay.refunded_money || null, card: pay.card_details && pay.card_details.card ? { brand: pay.card_details.card.card_brand, last4: pay.card_details.card.last_4 } : null };
  if (!doRefund) return info;
  if (pay.status !== "COMPLETED") return { ...info, ok: false, error: "payment not COMPLETED" };
  const amt = pay.amount_money;
  const rr = await sq(env, "POST", "/refunds", { idempotency_key: "dr70refund-" + pid, payment_id: pid, amount_money: amt, reason: reason || "Test payment refund" });
  if (!rr.ok) return { ...info, ok: false, error: "refund " + rr.status + " " + JSON.stringify(rr.j.errors || rr.j).slice(0, 300) };
  const f = rr.j.refund || {};
  return { ...info, refund: { id: f.id, status: f.status, amount_money: f.amount_money, created_at: f.created_at } };
}
