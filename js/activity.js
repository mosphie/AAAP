import { chatsListHtml, openEnquiry, drawContactPanel } from "./chat.js";
import { cfg, S, $, $$, esc, img, money, dtStr, dateStr, initial, toast, busy, openModal, closeModal, compress, TYPES, pct, ensureVerified, RULES, activeSuspension, isBlocked, blockPerson } from "./core.js";

const LABEL = { requested: "Requested", accepted: "Accepted", handedover: "With renter", completed: "Completed", declined: "Declined", cancelled: "Cancelled", refunded: "Refunded" };
const OPEN = ["requested", "accepted", "handedover"];
let filter = "all", openId = null, unsubChat = null;

const role = (o) => (o.providerId === S.user?.uid ? "provider" : "consumer");
const overdue = (o) => o.type === "rent" && o.status === "handedover" && o.end && Date.now() > o.end;
const needsMe = (o) => (role(o) === "provider" && o.status === "requested") || (o.dispute?.status === "open")
  || (o.status === "completed" && !S.reviews.some((r) => r.orderId === o.id && r.reviewerId === S.user.uid));
export const statusPill = (o) => `<span class="st ${esc(o.status)}">${LABEL[o.status] || esc(o.status)}</span>${overdue(o) ? ` <span class="st overdue">Overdue</span>` : ""}${o.dispute?.status === "open" ? ` <span class="st dispute">Problem reported</span>` : ""}`;
const thumb = (o) => { const l = S.listings.find((x) => x.id === o.listingId); const p = img(l?.photos?.[0]); return p ? `<img src="${esc(p)}" alt="">` : initial(o.listingTitle); };

export function renderActivity() {
  // The Buying / Selling switch decides which side shows.
  if (S.activityRole !== "chats" || location.hash === "#activity") S.activityRole = S.mode === "seller" ? "provider" : "consumer";
  $("#view").innerHTML = `<section class="page"><h1>${S.activityRole === "chats" ? "Messages" : S.mode === "seller" ? "Orders for my shop" : "My orders"}</h1>
    <div class="bar"><span class="seg" id="roleSeg">${S.mode === "seller" ? `<button data-r="provider" aria-pressed="${S.activityRole === "provider"}">Orders received</button>` : `<button data-r="consumer" aria-pressed="${S.activityRole === "consumer"}">Buying, hiring &amp; booking</button>`}<button data-r="chats" aria-pressed="${S.activityRole === "chats"}">Chats${(S.enquiries || []).length ? ` (${S.enquiries.length})` : ""}</button></span></div>
    <div class="chips" id="fChips">${[["all", "All"], ["action", "Needs action"], ["open", "In progress"], ["completed", "Completed"], ["closed", "Cancelled"]].map(([k, t]) => `<button class="chip" data-f="${k}" aria-pressed="${filter === k}">${t}</button>`).join("")}</div>
    <div id="actList"></div></section>`;
  $("#roleSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; S.activityRole = b.dataset.r; $$("#roleSeg button").forEach((x) => x.setAttribute("aria-pressed", x === b)); refreshActivity(); };
  $("#fChips").onclick = (e) => { const b = e.target.closest(".chip"); if (!b) return; filter = b.dataset.f; $$("#fChips .chip").forEach((x) => x.setAttribute("aria-pressed", x === b)); refreshActivity(); };
  refreshActivity();
}

export function refreshActivity() {
  const box = $("#actList"); if (!box || !S.user) return;
  const chips = $("#fChips"); if (chips) chips.classList.toggle("hide", S.activityRole === "chats");
  if (S.activityRole === "chats") {
    box.innerHTML = chatsListHtml();
    box.onclick = (e) => { const r = e.target.closest("[data-enq]"); if (r) openEnquiry(r.dataset.enq); };
    return;
  }
  const mine = S.orders.filter((o) => role(o) === S.activityRole).filter((o) =>
    filter === "all" || (filter === "action" && needsMe(o)) || (filter === "open" && OPEN.includes(o.status)) || (filter === "completed" && o.status === "completed") || (filter === "closed" && ["declined", "cancelled", "refunded"].includes(o.status)))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const prov = S.activityRole === "provider";
  box.innerHTML = mine.length ? `<div class="list">${mine.map((o) => `<button class="row" data-o="${esc(o.id)}">
      <div class="mini">${thumb(o)}</div>
      <div><b>${esc(o.listingTitle)}</b> <span class="ttag ${esc(o.type)}" style="position:static;font-size:11px">${TYPES[o.type]?.short}</span><div>${statusPill(o)}</div>
        <div class="muted small">${prov ? `From ${esc(o.consumerName)}` : `With ${esc(o.providerName)}`} · ${o.type === "rent" ? `${esc(dtStr(o.start))} → ${esc(dtStr(o.end))}` : o.type === "service" ? esc(dtStr(o.when)) : `${esc(o.units)} × ${esc(o.unitWord)}`} · ${o.method === "delivery" ? "Delivery" : o.method === "onsite" ? "On site" : "Collect"}</div></div>
      <div class="acts"><b class="nowrap">${prov ? money(o.providerPayout) : money(o.total)}</b>${needsMe(o) ? `<span class="badge-dot">!</span>` : ""}</div></button>`).join("")}</div>`
    : `<div class="empty"><h3>Nothing here yet</h3><p class="muted">${prov ? "Requests for your listings show up here." : "Things you buy, hire or book show up here."}</p><a class="btn primary" href="#${prov ? "list" : "search"}">${prov ? "+ List something" : "Find something"}</a></div>`;
  box.onclick = (e) => { const r = e.target.closest("[data-o]"); if (r) openOrder(r.dataset.o); };
}

/* ---------------- order detail ---------------- */
export function openOrder(id) {
  const o = S.orders.find((x) => x.id === id);
  if (!o) { if (S.orders.length) toast("Couldn't find that order."); return; }
  openId = id;
  const otherId = role(o) === "provider" ? o.consumerId : o.providerId, otherName = role(o) === "provider" ? o.consumerName : o.providerName;
  openModal(`<div class="info"><div id="odTop"></div>
    <div id="ordContact"></div>
    <h3 style="margin:8px 0 0">Messages</h3><div class="chat" id="chat"><p class="muted small">No messages yet. Say hi and arrange the details.</p></div>
    ${isBlocked(otherId) ? `<p class="hint">You've blocked ${esc(otherName)}, so messages are off. Unblock in Profile › Settings.</p>`
      : `<form class="chatform" id="chatForm"><input id="chatText" maxlength="1000" placeholder="Write a message" aria-label="Message"><button class="btn dark">Send</button></form>
    <div class="pills"><button class="btn ghost small" type="button" id="blockHere">Block ${esc(otherName)}</button></div>`}</div>`);
  const bh = $("#blockHere"); if (bh) bh.onclick = async () => { if (await blockPerson(otherId, otherName)) closeModal(); };
  S.onModalClose = () => { openId = null; if (unsubChat) { unsubChat(); unsubChat = null; } };
  drawOrder();
  if (!["requested", "declined"].includes(o.status)) drawContactPanel($("#ordContact"), "ord:" + id, role(o) === "provider" ? o.consumerName : o.providerName);
  if (unsubChat) unsubChat();
  unsubChat = S.be.listen(`orders/${id}/messages`, [], (rows) => {
    const c = $("#chat"); if (!c) return;
    rows.sort((a, b) => a.at - b.at);
    c.innerHTML = rows.length ? rows.map((m) => `<div class="msg ${m.from === S.user.uid ? "mine" : ""}">${esc(m.text)}${m.flag ? `<span class="flag" role="note">⚠ ${esc(m.flag)}</span>` : ""}<small>${m.from === S.user.uid ? "You" : esc(m.fromName)} · ${esc(dtStr(m.at))}</small></div>`).join("") : `<p class="muted small">No messages yet. Say hi and arrange the details.</p>`;
    c.scrollTop = c.scrollHeight;
  }, (e) => toast(e.message));
  if (!$("#chatForm")) return;
  $("#chatForm").onsubmit = async (e) => {
    e.preventDefault(); const t = $("#chatText").value.trim(); if (!t) return;
    if (!(await ensureVerified())) return;
    $("#chatText").value = "";
    try { await S.be.add(`orders/${id}/messages`, { from: S.user.uid, fromName: S.profile.name, text: t, at: Date.now() }); }
    catch (x) { toast(x.message); $("#chatText").value = t; }
  };
}
export function refreshOrder() { if (openId && $("#odTop")) drawOrder(); }

function drawOrder() {
  const o = S.orders.find((x) => x.id === openId); if (!o) return;
  const r = role(o), prov = r === "provider", other = prov ? o.consumerName : o.providerName;
  const shared = ["accepted", "handedover", "completed"].includes(o.status);
  const when = o.type === "rent" ? `${dtStr(o.start)} → ${dtStr(o.end)}` : o.type === "service" ? dtStr(o.when) : "";
  const myReview = S.reviews.find((x) => x.orderId === o.id && x.reviewerId === S.user.uid);
  const facts = [
    ["Type", TYPES[o.type]?.label], ["Quantity", `${o.units} × ${o.unitWord} @ ${money(o.price)}`], when && [o.type === "rent" ? "Hire period" : "Time", when],
    ["Fulfilment", o.method === "delivery" ? "Provider delivers" : o.method === "onsite" ? "Provider comes to the address" : `Collect from ${o.providerSuburb}`],
    o.address && ["Address", o.address], o.details && ["Job details", o.details], o.note && ["Note", o.note],
    shared && [prov ? "Customer phone" : "Provider phone", (prov ? o.consumerPhone : o.providerPhone) || "Not shared yet"],
    o.handoverNote && ["Condition at handover", o.handoverNote], o.returnNote && ["Condition at return", o.returnNote],
    o.dispute && ["Problem reported", `${o.dispute.reason}: ${o.dispute.text || ""} (${o.dispute.status}${o.dispute.resolution ? " · " + o.dispute.resolution : ""})`],
  ].filter(Boolean);
  const money1 = prov
    ? `<div><span>${o.type === "rent" ? "Hire" : o.type === "service" ? "Service" : "Items"}</span><span>${money(o.subtotal)}</span></div>${o.deliveryFee ? `<div><span>Delivery fee</span><span>${money(o.deliveryFee)}</span></div>` : ""}<div><span>AAT commission (${pct(cfg.commissionRate ?? 0.1)})</span><span>−${money(o.commission)}</span></div><div class="total"><span>You receive</span><span>${money(o.providerPayout)}</span></div>`
    : `<div><span>${o.type === "rent" ? "Hire" : o.type === "service" ? "Service" : "Items"}</span><span>${money(o.subtotal)}</span></div>${o.deliveryFee ? `<div><span>Delivery</span><span>${money(o.deliveryFee)}</span></div>` : ""}${o.serviceFee ? `<div><span>AAT service fee</span><span>${money(o.serviceFee)}</span></div>` : ""}<div class="total"><span>You pay</span><span>${money(o.total)}</span></div>${o.deposit ? `<div class="small muted"><span>Refundable deposit at handover</span><span>${money(o.deposit)}</span></div>` : ""}`;
  const photos = [o.handoverPhoto, o.returnPhoto].map(img).filter(Boolean);
  let acts = "";
  if (prov && o.status === "requested") acts = `<button class="btn primary" data-a="accept">Accept</button><button class="btn" data-a="decline">Decline</button>`;
  if (!prov && o.status === "requested") acts = `<button class="btn" data-a="cancel">Cancel request</button>`;
  if (prov && o.status === "accepted") acts = o.type === "rent" ? `<button class="btn primary" data-a="handover">Record handover</button><button class="btn danger" data-a="pcancel">Cancel &amp; refund</button>`
    : `<button class="btn primary" data-a="complete">${o.type === "service" ? "Mark job done" : o.method === "delivery" ? "Mark delivered" : "Mark collected"}</button><button class="btn danger" data-a="pcancel">Cancel &amp; refund</button>`;
  if (prov && o.status === "handedover") acts = `<button class="btn primary" data-a="return">Item returned</button>`;
  if (["accepted", "handedover", "completed"].includes(o.status) && !o.dispute) acts += `<button class="btn" data-a="dispute">Report a problem</button>`;
  // Reviews: after any order that was accepted, including ones with a problem, cancelled or refunded.
  const reviewable = o.status === "completed" || !!o.dispute || (["refunded", "cancelled"].includes(o.status) && !!o.acceptedAt);
  if (reviewable && !myReview) acts += `<button class="btn dark" data-a="review">Review ${esc(other)}</button>`;
  $("#odTop").innerHTML = `<div class="pills"><span class="ttag ${esc(o.type)}" style="position:static">${TYPES[o.type]?.label}</span>${statusPill(o)}</div>
    <h2 style="margin:6px 0 0">${esc(o.listingTitle)}</h2>
    <div class="who"><span class="avatar">${initial(other)}</span><div><b>${esc(other)}</b><div class="muted small">${prov ? "Customer" : "Provider"} · requested ${esc(dateStr(o.createdAt))}</div></div></div>
    ${overdue(o) ? `<p class="err">This hire was due back ${esc(dtStr(o.end))}. ${prov ? "Message the renter below." : "Please return it or message the provider."}</p>` : ""}
    <dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    ${photos.length ? `<div class="photos">${photos.map((p) => `<div class="p"><img src="${esc(p)}" alt="Condition photo"></div>`).join("")}</div>` : ""}
    <div class="sum">${money1}</div>
    <div class="pills" id="oActs">${acts}</div><div class="err" id="oErr"></div>
    <details><summary class="small muted">Timeline</summary><div class="timeline">${(o.history || []).map((h) => `<span>${esc(dtStr(h.at))} · ${esc(h.text)}</span>`).join("")}</div></details>`;
  $("#oActs").onclick = (e) => { const b = e.target.closest("[data-a]"); if (b) act(o, b.dataset.a, b); };
}

const hist = (o, text) => [...(o.history || []), { at: Date.now(), by: role(o), text }];

async function act(o, a, btn) {
  const err = $("#oErr"); err.textContent = "";
  const now = Date.now(), lp = "listings/" + o.listingId, op = "orders/" + o.id;
  try {
    if (a === "accept") {
      let phone = S.priv?.phone;
      if (!phone) { phone = (prompt("Your phone number, shared with this customer:") || "").trim(); if (!phone) return; S.priv = { ...(S.priv || {}), phone }; await S.be.set("private/" + S.user.uid, { phone }, true); }
      busy(btn, true, "Accepting…");
      if (S.be.acceptOrder) await S.be.acceptOrder(o.id, phone, hist(o, "Accepted by provider · payment taken (simulated)"));
      else await S.be.transact(async (t) => {
        const l = await t.get(lp);
        if (!l) throw new Error("This listing no longer exists, so the request can't be accepted. Decline it instead.");
        if (o.type === "buy") { if ((l.quantity || 0) < o.units) throw new Error(`You only have ${l.quantity || 0} left. Decline, or update your stock first.`); t.update(lp, { quantity: l.quantity - o.units, updatedAt: now }); }
        if (o.type === "rent") {
          if ((l.booked || []).some((b) => o.start < b.end && o.end > b.start)) throw new Error("These dates clash with a booking you've already accepted.");
          t.update(lp, { booked: [...(l.booked || []), { start: o.start, end: o.end, orderId: o.id }], updatedAt: now });
        }
        t.update(op, { status: "accepted", providerPhone: phone, acceptedAt: now, updatedAt: now, history: hist(o, "Accepted by provider · payment taken (simulated)") });
      });
      toast("Accepted. The customer can now see your phone number.");
    } else if (a === "decline" || a === "cancel" || a === "pcancel") {
      const reason = a === "cancel" ? "Cancelled by customer" : (prompt(a === "decline" ? "Reason for declining (shown to the customer):" : "Reason for cancelling (the customer is refunded):") ?? null);
      if (reason === null) return;
      if (a !== "cancel" && !confirm(a === "decline" ? "Decline this request?" : "Cancel and refund this order?")) return;
      if (a === "cancel" && !confirm("Cancel your request?")) return;
      busy(btn, true, "Updating…");
      if (a === "pcancel") {
        const patch = { status: "refunded", cancelReason: reason || "Cancelled by provider", updatedAt: now, history: hist(o, `Cancelled by provider · full refund (simulated)${reason ? ": " + reason : ""}`) };
        if (S.be.releaseOrder) await S.be.releaseOrder(o.id, patch);
        else await S.be.transact(async (t) => {
          const l = await t.get(lp);
          if (l && o.type === "buy") t.update(lp, { quantity: (l.quantity || 0) + o.units, updatedAt: now });
          if (l && o.type === "rent") t.update(lp, { booked: (l.booked || []).filter((b) => b.orderId !== o.id), updatedAt: now });
          t.update(op, patch);
        });
      } else {
        await S.be.update(op, { status: a === "decline" ? "declined" : "cancelled", cancelReason: reason, updatedAt: now, history: hist(o, a === "decline" ? `Declined${reason ? ": " + reason : ""}` : "Cancelled by customer") });
      }
      toast("Updated");
    } else if (a === "handover" || a === "return") {
      return conditionForm(o, a);
    } else if (a === "complete") {
      busy(btn, true, "Updating…");
      await S.be.update(op, { status: "completed", completedAt: now, updatedAt: now, history: hist(o, "Completed · provider payout scheduled (simulated)") });
      toast("Completed. Nice work!");
    } else if (a === "dispute") {
      return disputeForm(o);
    } else if (a === "review") {
      return reviewForm(o);
    }
  } catch (x) { err.textContent = x.message; busy(btn, false); }
}

function subForm(html, onSubmit) {
  const box = $("#oActs"); box.innerHTML = `<form class="form" id="sub" style="width:100%;gap:10px">${html}<div class="pills"><button class="btn primary" type="submit">Save</button><button class="btn ghost" type="button" id="subX">Back</button></div></form>`;
  $("#subX").onclick = drawOrder;
  $("#sub").onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector("[type=submit]"); busy(b, true); try { await onSubmit(); } catch (x) { $("#oErr").textContent = x.message; busy(b, false); } };
}
function conditionForm(o, a) {
  let photo = "";
  subForm(`<div class="field"><label for="cn">${a === "handover" ? "Condition at handover" : "Condition at return"}</label><textarea id="cn" required placeholder="${a === "handover" ? "e.g. Works perfectly, small scratch on case" : "e.g. Returned clean, no new damage"}"></textarea></div>
    <div class="field"><label for="cp">Condition photo (recommended)</label><input type="file" id="cp" accept="image/*"></div>
    ${a === "return" && o.deposit ? `<label class="opt"><input type="checkbox" id="dep" checked><span><b>Return the ${money(o.deposit)} deposit</b><br><span class="muted small">Untick to hold it and report a problem.</span></span></label>` : ""}`, async () => {
    const f = $("#cp").files[0]; if (f) photo = await compress(f, 700, 0.65);
    const now = Date.now(), note = $("#cn").value.trim(), dep = $("#dep") ? $("#dep").checked : true;
    if (a === "handover") {
      await S.be.update("orders/" + o.id, { status: "handedover", handoverNote: note, handoverPhoto: photo, handedOverAt: now, updatedAt: now, history: hist(o, "Handed over to renter") });
      toast("Handover recorded");
    } else {
      const patch = { status: "completed", returnNote: note, returnPhoto: photo, returnedAt: now, completedAt: now, updatedAt: now,
        history: hist(o, `Returned${o.end && now > o.end ? " late" : ""} · ${o.deposit ? (dep ? "deposit returned" : "deposit held") : "no deposit"} · payout scheduled (simulated)`) };
      if (S.be.releaseOrder) await S.be.releaseOrder(o.id, patch);
      else await S.be.transact(async (t) => {
        const l = await t.get("listings/" + o.listingId);
        if (l) t.update("listings/" + o.listingId, { booked: (l.booked || []).filter((b) => b.orderId !== o.id), updatedAt: now });
        t.update("orders/" + o.id, patch);
      });
      if (!dep) { drawOrder(); return disputeForm(S.orders.find((x) => x.id === o.id) || o, "Item damaged"); }
      toast("Return recorded. Hire complete.");
    }
  });
}
const prov2 = (o) => (role(o) === "provider" ? "customer" : o.type === "service" ? "provider" : "seller");
function disputeForm(o, preset) {
  const reasons = ["Item not returned", "Item damaged", "Incorrect product", "Not delivered", "Service not performed", "Late delivery or return", "Payment issue", "Other"];
  subForm(`<div class="field"><label for="dr">What went wrong?</label><select id="dr">${reasons.map((r) => `<option ${r === preset ? "selected" : ""}>${r}</option>`).join("")}</select></div>
    <div class="field"><label for="dt">Details</label><textarea id="dt" required placeholder="What happened? What would fix it (return, swap, partial refund)?"></textarea></div>
    <p class="hint"><b>Returns and refunds are arranged between you and the ${prov2(o)}.</b> AAT is the meeting place, not a party to the deal, and doesn't decide who is right. This report is saved on the order and shown to the other person. AAT steps in only for scams, safety risks or broken rules. You can still leave a review.</p>`, async () => {
    const now = Date.now();
    await S.be.update("orders/" + o.id, { dispute: { by: role(o), byName: S.profile.name, reason: $("#dr").value, text: $("#dt").value.trim(), at: now, status: "open" }, updatedAt: now, history: hist(o, `Problem reported: ${$("#dr").value}`) });
    toast("Problem recorded. Message the other person to arrange a fix.");
  });
}
function reviewForm(o) {
  const prov = role(o) === "provider";
  const pick = { seller: 0, item: 0 };
  const starRow = (id, label) => `<span class="lbl">${label}</span><div class="rate" id="${id}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-pressed="false" aria-label="${n} star${n > 1 ? "s" : ""}">★</button>`).join("")}</div>`;
  subForm(`${prov ? starRow("rateS", "How was the customer?")
      : starRow("rateS", `Rate the ${o.type === "service" ? "provider" : "seller"}: ${esc(o.providerName || "")}`) + starRow("rateI", `Rate the ${o.type === "service" ? "service" : "item"}: ${esc(o.listingTitle || "")}`)}
    <div class="field"><label for="rt">Review (optional)</label><textarea id="rt" maxlength="500" placeholder="${prov ? "Easy to deal with? On time?" : "Was it as described? Easy to deal with?"}"></textarea></div>
    <p class="hint">Be honest and fair. Ratings decide who stays on AAT: sellers with very low ratings are put on hold.</p>`, async () => {
    if (!pick.seller) throw new Error(prov ? "Tap a star rating first." : "Rate the seller first.");
    if (!prov && !pick.item) throw new Error("Rate the item too.");
    if (!(await ensureVerified())) throw new Error("Verify your email to leave reviews.");
    const rec = { orderId: o.id, listingId: o.listingId, reviewerId: S.user.uid, reviewerName: S.profile.name, revieweeId: prov ? o.consumerId : o.providerId,
      role: role(o), rating: pick.seller, text: $("#rt").value.trim(), createdAt: Date.now() };
    if (!prov) rec.itemRating = pick.item;
    await S.be.set(`reviews/${o.id}_${S.user.uid}`, rec);
    if (S.be.mode === "demo") await enforceRatingsDemo(rec);   // live mode: the database does this itself
    toast("Thanks for the review"); drawOrder();
  });
  const bind = (id, key) => { const el = $("#" + id); if (el) el.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; pick[key] = +b.dataset.n; $$(`#${id} button`).forEach((x) => x.setAttribute("aria-pressed", +x.dataset.n <= pick[key])); }; };
  bind("rateS", "seller"); bind("rateI", "item");
}

// Demo mode only: the same hold / ban / hide rules the database applies in live mode (see supabase.sql).
async function enforceRatingsDemo(rec) {
  if (rec.role === "provider") return;
  const all = await new Promise((res) => { let off = null; off = S.be.listen("reviews", [], (rows) => { res(rows); setTimeout(() => off && off(), 0); }); });
  let holds = []; try { holds = JSON.parse(localStorage.getItem("aat.demoHolds") || "[]"); } catch {}
  const seller = rec.revieweeId, mine = holds.filter((h) => h.userId === seller);
  const lastEnd = Math.max(0, ...mine.map((h) => h.ends || 0));
  const rs = all.filter((r) => r.revieweeId === seller && r.role !== "provider" && r.createdAt > lastEnd);
  const sus = await S.be.get("suspensions/" + seller);
  if (rs.length >= RULES.minReviews && !activeSuspension(sus)) {
    const avg = rs.reduce((t, r) => t + r.rating, 0) / rs.length;
    if (avg < RULES.holdBelow) {
      const now = Date.now(), recent = mine.filter((h) => h.kind === "hold" && h.starts > now - RULES.banWindowDays * 864e5).length;
      const ban = recent + 1 >= RULES.banAfterHolds, ends = ban ? null : now + RULES.holdDays * 864e5;
      const reason = ban ? `Banned: put on hold ${recent + 1} times in ${RULES.banWindowDays} days for low ratings` : `On hold for ${RULES.holdDays} days: average seller rating ${avg.toFixed(1)} from ${rs.length} reviews (below ${RULES.holdBelow})`;
      await S.be.set("suspensions/" + seller, { reason, by: "auto", auto: ban ? "ban" : "hold", at: now, until: ends });
      holds.push({ userId: seller, kind: ban ? "ban" : "hold", starts: now, ends: ends || 8.64e15 }); localStorage.setItem("aat.demoHolds", JSON.stringify(holds));
    }
  }
  const items = all.filter((r) => r.listingId === rec.listingId && r.itemRating);
  if (items.length >= RULES.minReviews && items.reduce((t, r) => t + r.itemRating, 0) / items.length < RULES.hideItemBelow) {
    const l = await S.be.get("listings/" + rec.listingId);
    if (l && l.status === "active") await S.be.update("listings/" + rec.listingId, { status: "review" });
  }
}
