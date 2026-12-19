// Seller home ("My shop"): what you sell, hire out and offer, plus requests waiting for you.
import { S, $, esc, money, go, toast, TYPES, priceLabel, availLabel, initial, img, dtStr } from "./core.js";

const SECTIONS = [
  ["buy", "Items for sale", "Things you sell: from snacks to furniture.", "+ Sell an item"],
  ["rent", "Items for hire", "Tools, gear and gadgets people can borrow for a fee.", "+ Hire out an item"],
  ["service", "Services you offer", "Jobs you do for people: mowing, cleaning, moving and more.", "+ Offer a service"],
];
const STATUS = { active: ["completed", "Live"], paused: ["requested", "Paused"], review: ["requested", "Waiting for AAT review"], removed: ["cancelled", "Removed by AAT"] };

export function renderSell() {
  $("#view").innerHTML = `<section class="page">
    <div class="pills" style="justify-content:space-between;align-items:center">
      <div><span class="kick" style="display:block">SELLING MODE</span><h1 style="margin:2px 0 0">My shop</h1></div>
      <a class="btn primary" href="#list">+ List something</a></div>
    <p class="muted" style="margin:6px 0 0">Everything you sell, hire out and offer, in one place. Switch to <b>Buying</b> at the top to shop.</p>
    <div id="sellBody"></div></section>`;
  $("#view").onclick = (e) => {
    const add = e.target.closest("[data-add]"); if (add) { S.editingId = null; S.listType = add.dataset.add; return go("list"); }
    const ed = e.target.closest("[data-edit]"); if (ed) { S.editingId = ed.dataset.edit; return go("list"); }
    const on = e.target.closest("[data-on]");
    if (on) {
      const l = S.listings.find((x) => x.id === on.dataset.on); if (!l) return;
      S.be.update("listings/" + l.id, { online: l.online === false, updatedAt: Date.now() }).then(() => toast("Availability updated"), (x) => toast(x.message));
    }
  };
  refreshSell();
}

export function refreshSell() {
  const box = $("#sellBody"); if (!box || !S.user) return;
  const uid = S.user.uid;
  const mine = S.listings.filter((l) => l.providerId === uid && l.status !== "deleted").sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const sold = S.orders.filter((o) => o.providerId === uid);
  const waiting = sold.filter((o) => o.status === "requested");
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const earned = sold.filter((o) => o.status === "completed" && (o.completedAt || o.updatedAt || o.createdAt || 0) >= monthStart.getTime())
    .reduce((s, o) => s + (o.providerPayout || 0), 0);
  const live = mine.filter((l) => l.status === "active" && l.online !== false).length;

  const row = (l) => {
    const [cls, word] = STATUS[l.status] || STATUS.paused;
    const pic = l.photos && l.photos[0] && img(l.photos[0]);
    return `<div class="row" style="cursor:default">
      <div class="mini">${pic ? `<img src="${esc(pic)}" alt="">` : initial(l.title)}</div>
      <div><b>${esc(l.title)}</b>
        <div class="muted small">${priceLabel(l)} · ${l.type === "buy" ? `${esc(l.quantity)} in stock · ` : ""}${esc(availLabel(l))}</div>
        <span class="st ${cls}">${word}</span>${l.online === false ? ` <span class="st requested">Unavailable</span>` : ""}</div>
      <div class="acts"><button class="btn small" type="button" data-on="${esc(l.id)}">${l.online === false ? "Set available" : "Set unavailable"}</button>
        <button class="btn small" type="button" data-edit="${esc(l.id)}">Edit</button></div></div>`;
  };

  box.innerHTML = `
    <div class="stats" style="margin-top:16px">
      <a class="stat hot" href="#activity" data-seller-orders><div class="muted">Waiting for you</div><div class="n">${waiting.length}</div><div class="small">requests to accept</div></a>
      <div class="stat"><div class="muted">Live listings</div><div class="n">${live}</div><div class="small">of ${mine.length} in total</div></div>
      <a class="stat" href="#dashboard"><div class="muted">Earned this month</div><div class="n">${money(earned)}</div><div class="small">after AAT's commission</div></a></div>
    ${waiting.length ? `<h2>Requests waiting for you</h2><div class="list">${waiting.slice(0, 5).map((o) => `<a class="row" href="#order-${esc(o.id)}">
        <div class="mini">${initial(o.listingTitle || "?")}</div>
        <div><b>${esc(o.listingTitle || "Order")}</b><div class="muted small">${esc(o.consumerName || "A member")} · ${money(o.total || 0)} · ${esc(dtStr(o.createdAt))}</div></div>
        <span class="btn small primary">Review</span></a>`).join("")}</div>` : ""}
    ${SECTIONS.map(([type, title, blurb, addLabel]) => {
      const rows = mine.filter((l) => l.type === type);
      return `<div class="pills" style="justify-content:space-between;align-items:end;margin-top:26px">
          <div><h2 style="margin:0">${title} <span class="muted small">(${rows.length})</span></h2><div class="muted small">${blurb}</div></div>
          <button class="btn small" type="button" data-add="${type}">${addLabel}</button></div>
        ${rows.length ? `<div class="list" style="margin-top:8px">${rows.map(row).join("")}</div>`
          : `<div class="empty" style="padding:18px"><p class="muted" style="margin:0">Nothing here yet. ${esc(TYPES[type].label)} listings you add show up here.</p></div>`}`;
    }).join("")}`;
  const so = box.querySelector("[data-seller-orders]");
  if (so) so.onclick = (e) => { e.preventDefault(); S.activityRole = "provider"; go("activity"); };
}
