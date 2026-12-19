// Member dashboard: "My dashboard" for every member, with a Selling view and a Buying view.
// It only shows the member's own data. (The admin dashboard is separate: #admin, admins only.)
import { cfg, S, $, esc, money, dtStr, ratingFor, buyerRatingFor, itemRatingFor, stars, TYPES, activeSuspension, RULES } from "./core.js";
import { columnChart, barList, lastDays, lastWeeks, bucketSum } from "./charts.js";
import { holdText } from "./profile.js";

let view = "selling";
const DONE = (o) => o.status === "completed";
const OPEN = ["requested", "accepted", "handedover", "ready"];
const when = (o) => o.completedAt || o.updatedAt || o.createdAt;
const kp = (label, value, sub = "") => `<div class="stat"><div class="muted">${esc(label)}</div><div class="n">${value}</div>${sub ? `<div class="small">${sub}</div>` : ""}</div>`;

export function renderDashboard() {
  if (S.dashMode !== S.mode) { S.dashMode = S.mode; view = S.mode === "buyer" ? "buying" : "selling"; }
  $("#view").innerHTML = `<section class="page">
    <div class="pills" style="justify-content:space-between;align-items:center">
      <h1 style="margin:0">My dashboard</h1>
      <span class="seg" id="dSeg" role="group" aria-label="Dashboard view">
        <button data-v="selling" aria-pressed="${view === "selling"}">Selling</button><button data-v="buying" aria-pressed="${view === "buying"}">Buying</button></span></div>
    <p class="muted" style="margin:6px 0 0">Only you can see this. Figures update live.</p>
    <div id="dBody"></div></section>`;
  $("#dSeg").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; view = b.dataset.v; renderDashboard(); };
  refreshDashboard();
}

export function refreshDashboard() {
  const box = $("#dBody"); if (!box || !S.user) return;
  box.innerHTML = view === "selling" ? selling() : buying();
}

function selling() {
  const me = S.user.uid;
  const sold = S.orders.filter((o) => o.providerId === me);
  const done = sold.filter(DONE), open = sold.filter((o) => OPEN.includes(o.status));
  const toAct = sold.filter((o) => o.status === "requested").length;
  const mine = S.listings.filter((l) => l.providerId === me);
  const active = mine.filter((l) => l.status === "active").length;
  const earned = done.reduce((t, o) => t + (o.providerPayout || 0), 0);
  const commission = done.reduce((t, o) => t + (o.commission || 0), 0);
  const r = ratingFor(me);
  const chats = (S.enquiries || []).filter((e) => e.sellerId === me).length;
  const sus = activeSuspension(S.suspension) ? `<div class="banner" style="border-radius:12px;padding:12px 14px;margin:12px 0"><b>${esc(holdText())}</b></div>` : "";
  const warn = !sus && r.count >= RULES.minReviews && r.avg < RULES.holdBelow + 0.5
    ? `<div class="banner" style="border-radius:12px;padding:12px 14px;margin:12px 0">Your seller rating is ${r.avg.toFixed(1)}. Below ${RULES.holdBelow} your account goes on hold for ${RULES.holdDays} days. Reply quickly, describe items accurately and keep your promises.</div>` : "";
  // per listing: completed sales, earnings, item rating
  const per = mine.map((l) => {
    const os = done.filter((o) => o.listingId === l.id), ir = itemRatingFor(l.id);
    return { label: l.title, value: os.reduce((t, o) => t + (o.providerPayout || 0), 0), extra: `${os.length} completed${ir.count ? ` · item ${ir.avg.toFixed(1)}★ (${ir.count})` : ""}` };
  }).sort((a, b) => b.value - a.value).slice(0, 8);
  const byType = Object.keys(TYPES).map((t) => ({ label: TYPES[t].label, value: done.filter((o) => o.type === t).length }));
  if (!mine.length && !sold.length) return `${sus}<div class="empty" style="margin-top:16px"><h3>You haven't sold anything yet</h3><p class="muted">List something to hire, sell or a service you offer. Your sales, earnings and ratings will show here.</p><a class="btn primary" href="#list">+ List something</a></div>`;
  return `${sus}${warn}
    <div class="stats" style="margin-top:14px">
      ${kp("You've earned", esc(money(earned)), `after AAT's ${esc(money(commission))} commission`)}
      ${kp("Completed sales", esc(done.length), `${esc(open.length)} in progress`)}
      ${kp("Waiting for you", `<a href="#activity">${esc(toAct)}</a>`, toAct ? "requests to accept or decline" : "nothing to action")}
      ${kp("Seller rating", r.count ? esc(r.avg.toFixed(1)) + "★" : "–", r.count ? `${esc(r.count)} review${r.count > 1 ? "s" : ""}` : "no reviews yet")}
      ${kp("Active listings", `<a href="#profile">${esc(active)}</a>`, `${esc(mine.length)} in total`)}
      ${kp("Buyer chats", `<a href="#activity">${esc(chats)}</a>`, "Activity › Chats")}
    </div>
    <div class="charts">
      ${columnChart({ title: "Your earnings per day, last 14 days", rows: bucketSum(lastDays(14), done, when, (o) => o.providerPayout || 0), fmt: (v) => money(v), note: "completed orders" })}
      ${columnChart({ title: "Orders received per week, last 8 weeks", rows: bucketSum(lastWeeks(8), sold, (o) => o.createdAt), note: "all statuses" })}
      ${per.length ? barList({ title: "Earnings by listing", rows: per, fmt: (v) => money(v), note: "top 8, all time" }) : ""}
      ${barList({ title: "Completed sales by type", rows: byType, note: "all time" })}
    </div>
    ${earningsBreakdown(sold)}
    ${recent(sold, "Latest orders")}`;
}

// How a seller's earnings are worked out: sales + delivery − AAT commission = what they get.
function earningsBreakdown(sold) {
  const sum = (os, k) => os.reduce((t, o) => t + (o[k] || 0), 0);
  const done = sold.filter(DONE), pending = sold.filter((o) => ["accepted", "handedover", "ready"].includes(o.status));
  const refunded = sold.filter((o) => ["refunded", "cancelled"].includes(o.status) && o.acceptedAt);
  const now = new Date(), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime(), m1 = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
  const inRange = (a, b) => done.filter((o) => when(o) >= a && when(o) < b);
  const thisM = inRange(m0, Infinity), lastM = inRange(m1, m0);
  const rate = Math.round(Number(cfg.commissionRate ?? 0.1) * 100);
  const line = (label, v, cls = "") => `<tr class="${cls}"><td>${label}</td><td class="num">${esc(v)}</td></tr>`;
  return `<h2 style="margin-top:22px">How your earnings are worked out</h2>
    <div class="row2" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="chart"><table><tbody>
        ${line("Sales (price × quantity), completed orders", money(sum(done, "subtotal")))}
        ${line("+ Delivery fees you charged", money(sum(done, "deliveryFee")))}
        ${line(`− AAT commission (${rate}% of sales)`, "−" + money(sum(done, "commission")))}
        ${line("<b>= Your earnings</b>", money(sum(done, "providerPayout")), "total")}
      </tbody></table>
      <p class="small muted" style="margin:8px 0 0">Buyers pay no AAT fee. AAT's only income is the commission above. Payouts are simulated in this test version.</p></div>
      <div class="chart"><table><tbody>
        ${line("This month", money(sum(thisM, "providerPayout")))}
        ${line("Last month", money(sum(lastM, "providerPayout")))}
        ${line(`Coming (${pending.length} accepted order${pending.length === 1 ? "" : "s"} not finished yet)`, money(sum(pending, "providerPayout")))}
        ${line(`Refunded or cancelled after accepting (${refunded.length})`, money(sum(refunded, "providerPayout")) + " not earned")}
        ${line("Average per completed sale", done.length ? money(Math.round(sum(done, "providerPayout") / done.length)) : "–")}
      </tbody></table></div>
    </div>`;
}

function buying() {
  const me = S.user.uid;
  const bought = S.orders.filter((o) => o.consumerId === me);
  const done = bought.filter(DONE), open = bought.filter((o) => OPEN.includes(o.status));
  const spent = done.reduce((t, o) => t + (o.total || 0), 0);
  const toReview = bought.filter((o) => (DONE(o) || o.dispute || (["refunded", "cancelled"].includes(o.status) && o.acceptedAt))
    && !S.reviews.some((x) => x.orderId === o.id && x.reviewerId === me)).length;
  const r = buyerRatingFor(me);
  const chats = (S.enquiries || []).filter((e) => e.buyerId === me).length;
  const byType = Object.keys(TYPES).map((t) => ({ label: TYPES[t].label, value: done.filter((o) => o.type === t).reduce((s, o) => s + (o.total || 0), 0) }));
  if (!bought.length) return `<div class="empty" style="margin-top:16px"><h3>No orders yet</h3><p class="muted">Find something to hire, buy or book nearby. Your orders and spending will show here.</p><a class="btn primary" href="#search">Find something</a></div>`;
  return `<div class="stats" style="margin-top:14px">
      ${kp("You've spent", esc(money(spent)), "no AAT fees for buyers")}
      ${kp("Orders", esc(bought.length), `${esc(open.length)} in progress · ${esc(done.length)} completed`)}
      ${kp("Reviews to leave", `<a href="#activity">${esc(toReview)}</a>`, toReview ? "rate the seller and the item" : "all done")}
      ${kp("Your buyer rating", r.count ? esc(r.avg.toFixed(1)) + "★" : "–", r.count ? `${esc(r.count)} review${r.count > 1 ? "s" : ""} from sellers` : "no reviews yet")}
      ${kp("Seller chats", `<a href="#activity">${esc(chats)}</a>`, "Activity › Chats")}
    </div>
    <div class="charts">
      ${columnChart({ title: "Your spending per week, last 8 weeks", rows: bucketSum(lastWeeks(8), done, when, (o) => o.total || 0), fmt: (v) => money(v), note: "completed orders" })}
      ${barList({ title: "Spending by type", rows: byType, fmt: (v) => money(v), note: "all time" })}
    </div>
    ${recent(bought, "Latest orders")}`;
}

function recent(os, title) {
  const list = [...os].sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)).slice(0, 6);
  if (!list.length) return "";
  return `<h2 style="margin-top:22px">${esc(title)}</h2><div class="list">${list.map((o) => `<a class="row" href="#order-${esc(o.id)}" style="grid-template-columns:1fr auto;text-decoration:none;color:inherit">
    <div><b>${esc(o.listingTitle || "Order")}</b><div class="muted small">${esc(o.providerId === S.user.uid ? o.consumerName : o.providerName)} · ${esc(dtStr(o.updatedAt || o.createdAt))}</div></div>
    <div style="text-align:right"><b>${esc(money(o.providerId === S.user.uid ? o.providerPayout || 0 : o.total || 0))}</b><div class="small muted">${o.providerId === S.user.uid ? `${esc(money((o.subtotal || 0) + (o.deliveryFee || 0)))} − ${esc(money(o.commission || 0))} commission · ` : ""}${esc(o.status)}</div></div></a>`).join("")}</div>`;
}
export { stars };
