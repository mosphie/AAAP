// Seller home ("My shop"): what you sell, hire out and offer, plus requests waiting for you.
import { cfg, S, $, esc, money, go, toast, TYPES, priceLabel, availLabel, initial, img, dtStr, openModal, closeModal, myProfile, publishProfile, setMode } from "./core.js";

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
          : `<div class="empty" style="padding:18px"><p class="muted" style="margin:0">Nothing here yet. Tap “${esc(addLabel.replace("+ ", ""))}” to add one.</p></div>`}`;
    }).join("")}`;
  const so = box.querySelector("[data-seller-orders]");
  if (so) so.onclick = (e) => { e.preventDefault(); S.activityRole = "provider"; go("activity"); };
}

// ---------- seller account: set up (on) and switch off ----------
export function sellerSetup(after) {
  const p = myProfile(), pv = S.priv || {};
  openModal(`<div class="info"><span class="kick" style="display:block">SELLER ACCOUNT</span><h2 style="margin:2px 0 6px">Start selling on AAT</h2>
    <p class="muted" style="margin:0 0 10px">Sell items, hire out things you own, or offer services. It's free to list: AAT takes a ${esc(Math.round((cfg.commissionRate || 0) * 100))}% commission only when you make a sale. Buyers pay no AAT fee.</p>
    <form class="form" id="sellerForm">
      <div class="row2"><div class="field"><label for="sSub">Suburb</label><input id="sSub" type="text" required maxlength="60" value="${esc(p.suburb || "")}" autocomplete="address-level2"></div>
        <div class="field"><label for="sPc">Postcode</label><input id="sPc" type="text" required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" value="${esc(p.postcode || "")}" autocomplete="postal-code"></div></div>
      <div class="field"><label for="sPh">Mobile <span class="muted small">(kept private; only shared if you choose, with legit members)</span></label><input id="sPh" type="tel" required inputmode="tel" autocomplete="tel" value="${esc(pv.phone || "")}" placeholder="04xx xxx xxx"></div>
      <div class="field"><label for="sBio">About you or your business <span class="muted small">(shown on your profile)</span></label><textarea id="sBio" maxlength="500" rows="3" placeholder="e.g. Local handyman with 10 years' experience. Tools for hire in the Inner West.">${esc(p.bio || "")}</textarea></div>
      <label class="opt"><input type="checkbox" id="sBiz" ${p.isBusiness ? "checked" : ""}><span>I'm selling as a business</span></label>
      <div class="field ${p.isBusiness ? "" : "hide"}" id="sBizRow"><label for="sBizName">Business name</label><input id="sBizName" type="text" maxlength="80" value="${esc(p.businessName || "")}"></div>
      <label class="opt"><input type="checkbox" id="sAgree" required><span>I'll describe items and services honestly, follow the <a href="#community" target="_blank" rel="noopener">Community rules</a>, and arrange pick-up, delivery, returns and disputes directly with buyers. I understand <b>AAT is a platform tool and isn't a party to my sales</b>.</span></label>
      <p class="hint">You can add your ABN, licence and insurance later in Profile › Details. You can switch your seller account off any time.</p>
      <p class="err" id="sErr" role="alert"></p>
      <button class="btn primary" type="submit">Turn on my seller account</button></form></div>`);
  $("#sBiz").onchange = (e) => $("#sBizRow").classList.toggle("hide", !e.target.checked);
  $("#sellerForm").onsubmit = async (e) => {
    e.preventDefault();
    const phone = $("#sPh").value.trim();
    if (phone.replace(/\D/g, "").length < 8) { $("#sErr").textContent = "Please enter a mobile number."; return; }
    const btn = e.target.querySelector("[type=submit]"); btn.disabled = true;
    try {
      await S.be.set("private/" + S.user.uid, { phone }, true); S.priv = { ...(S.priv || {}), phone };
      await publishProfile({ seller: true, sellerSince: S.profile.sellerSince || Date.now(), suburb: $("#sSub").value.trim(), postcode: $("#sPc").value.trim(),
        bio: $("#sBio").value.trim(), isBusiness: $("#sBiz").checked, businessName: $("#sBiz").checked ? $("#sBizName").value.trim() : "" });
      setMode("seller"); closeModal(); toast("Your seller account is on. Welcome to selling!");
      go(after || "sell");
    } catch (x) { $("#sErr").textContent = x.message; btn.disabled = false; }
  };
}

export async function sellerOff() {
  const live = S.listings.filter((l) => l.providerId === S.user.uid && l.status === "active");
  const open = S.orders.filter((o) => o.providerId === S.user.uid && ["requested", "accepted", "active", "inProgress"].includes(o.status)).length;
  if (!confirm(`Switch off your seller account?\n\n• ${live.length} live listing(s) will be paused and hidden from buyers\n• You can't add new listings until you switch it back on${open ? `\n• You still need to finish or cancel ${open} open order(s)` : ""}\n\nYour listings, ratings and earnings history are kept.`)) return false;
  try {
    for (const l of live) await S.be.update("listings/" + l.id, { status: "paused", updatedAt: Date.now() });
    await publishProfile({ seller: false });
    setMode("buyer"); toast("Seller account switched off. Your listings are paused.");
    return true;
  } catch (x) { toast(x.message); return false; }
}
