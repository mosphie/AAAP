// "Ask the seller" chats (before an order) and the contact-sharing panel used in chats and orders.
// Contact details are only swapped when BOTH people pass AAT's checks (email confirmed, mobile on file,
// 18+, current terms accepted, not on hold), and each person chooses exactly what to share.
import { S, $, $$, esc, dtStr, toast, openModal, closeModal, ensureVerified, go, isBlocked, blockPerson, setBlocked } from "./core.js";

const CHECK_LABELS = { email: "Email confirmed", mobile: "Mobile on file", age: "18 or over", terms: "Agreed to AAT's terms", active: "Not on hold" };
const FIELD_LABELS = { phone: "Mobile", email: "Email", address: "Address" };
let unsub = null;

// Contact panel for a thread ("enq:<chat id>" or "ord:<order id>").
export async function drawContactPanel(el, thread, otherName) {
  if (!el || !S.be.threadContacts) return;
  let c;
  try { c = await S.be.threadContacts(thread); } catch (x) { el.innerHTML = `<p class="small muted">${esc(x.message)}</p>`; return; }
  if (c.blocked) { el.innerHTML = `<p class="hint">Contact sharing is off: one of you has blocked the other. Nothing shared between you can be seen.</p>`; return; }
  const acked = !!(S.priv && S.priv.shareAckAt);
  const checks = (o) => Object.entries(CHECK_LABELS).map(([k, t]) => `<span class="badge ${o[k] ? "ok" : ""}">${o[k] ? "✓" : "✗"} ${t}</span>`).join("");
  const prefs = (S.priv && S.priv.sharePrefs) || ["phone"];
  const theirs = c.theyShared ? Object.entries(c.theyShared).filter(([, v]) => v).map(([k, v]) => `<div><b>${esc(FIELD_LABELS[k] || k)}:</b> ${k === "phone" ? `<a href="tel:${esc(String(v).replace(/[^\d+]/g, ""))}">${esc(v)}</a>` : k === "email" ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : esc(v)}</div>`).join("") : "";
  el.innerHTML = `<details class="contact" ${c.theyShared || c.iShared.length ? "open" : ""}><summary><b>Contact details</b> <span class="muted small">${c.bothLegit ? "you can both share" : "locked until you both pass AAT's checks"}</span></summary>
    <div class="small" style="margin-top:8px"><div class="muted">${esc(otherName || "They")}</div><div class="badges">${checks(c.theirChecks)}</div>
      <div class="muted">You</div><div class="badges">${checks(c.myChecks)}</div></div>
    ${theirs ? `<div class="sharebox">${theirs}</div>` : c.bothLegit ? `<p class="small muted">${esc(otherName || "They")} ${c.theyOffered.length ? "shared details, but they're hidden until you both pass the checks." : "haven't shared contact details. Keep chatting here: it's safer, and it's your record if something goes wrong."}</p>` : ""}
    ${c.bothLegit ? `<form id="shareForm" class="pills" style="align-items:center">
        <span class="small">Share my:</span>${Object.entries(FIELD_LABELS).map(([k, t]) => `<label class="small" style="display:flex;gap:4px;align-items:center"><input type="checkbox" value="${k}" ${(c.iShared.length ? c.iShared : prefs).includes(k) ? "checked" : ""}>${t}</label>`).join("")}
        ${acked ? "" : `<label class="opt small" style="flex-basis:100%"><input type="checkbox" id="shareAck" required><span>I understand that ${esc(otherName || "the other member")} can keep, use or pass on what I share, and that <b>AAT isn't responsible</b> for how other members use details I choose to share.</span></label>`}
        <button class="btn small" type="submit">${c.iShared.length ? "Update" : "Share"}</button>${c.iShared.length ? `<button class="btn small ghost" type="button" id="unshare">Stop sharing</button>` : ""}</form>
        <p class="hint">${c.iShared.length ? `You're sharing: ${c.iShared.map((f) => FIELD_LABELS[f]).join(", ")}.` : "Nothing shared yet."} Only share what you're comfortable with. Once shared, AAT can't take details back from the other person, and isn't responsible for how they use them. Never share bank or card details: pay through AAT. <a href="#privacy">Privacy Policy</a></p>`
      : `<p class="hint">${!Object.values(c.myChecks).every(Boolean) ? "Finish your checks in Profile (confirm your email, add your mobile) to share details." : `${esc(otherName || "They")} haven't finished AAT's checks yet. Until they do, keep talking in this chat.`}</p>`}
  </details>`;
  const f = $("#shareForm", el);
  if (f) f.onsubmit = async (e) => {
    e.preventDefault(); const fields = $$("input:checked", f).map((x) => x.value).filter((v) => v in FIELD_LABELS);
    if (!fields.length) return toast("Tick what you want to share.");
    const ack = $("#shareAck", f);
    if (ack && !ack.checked) return toast("Please tick that you understand before sharing.");
    try {
      if (ack) { const at = Date.now(); await S.be.set("private/" + S.user.uid, { shareAckAt: at }, true); S.priv = { ...(S.priv || {}), shareAckAt: at }; }
      await S.be.shareContact(thread, fields); toast("Shared"); drawContactPanel(el, thread, otherName); } catch (x) { toast(x.message); }
  };
  const u = $("#unshare", el);
  if (u) u.onclick = async () => { try { await S.be.unshareContact(thread); toast("Stopped sharing"); drawContactPanel(el, thread, otherName); } catch (x) { toast(x.message); } };
}

// Open (or start) a chat with the seller of a listing.
export function openEnquiryForListing(l) {
  const ex = (S.enquiries || []).find((e) => e.listingId === l.id && e.buyerId === S.user.uid);
  openEnquiry(ex ? ex.id : null, l);
}
export function openEnquiry(id, l) {
  const e = id ? (S.enquiries || []).find((x) => x.id === id) : null;
  const mineAsSeller = e && e.sellerId === S.user.uid;
  const other = e ? (mineAsSeller ? e.buyerName : e.sellerName) : l.providerName || "the seller";
  const title = e ? e.listingTitle : l.title, listingId = e ? e.listingId : l.id;
  const otherId = e ? (mineAsSeller ? e.buyerId : e.sellerId) : l.providerId;
  openModal(`<div class="info">
    <div><span class="muted small">Chat about</span><h2 style="margin:0">${esc(title)}</h2><a class="small" href="#item-${esc(listingId)}">View listing</a></div>
    <p class="small muted" style="margin:0">Chat with ${esc(other)} before you ${mineAsSeller ? "accept" : "order"}. AAT is the meeting place only: the deal is between you two. Keep messages here so there's a record.</p>
    <div id="contactBox"></div>
    <div class="chat" id="chat"><p class="muted small">${e ? "Loading…" : "Ask about condition, timing, pick-up or delivery."}</p></div>
    ${isBlocked(otherId) ? `<p class="hint">You've blocked ${esc(other)}. <button class="btn small ghost" type="button" id="unblockHere">Unblock</button></p>`
      : `<form class="chatform" id="chatForm"><input id="chatText" maxlength="1000" placeholder="Write a message" aria-label="Message"><button class="btn dark">Send</button></form>
    <div class="pills"><button class="btn ghost small" type="button" id="blockHere">Block ${esc(other)}</button></div>`}</div>`);
  const bh = $("#blockHere"); if (bh) bh.onclick = async () => { if (await blockPerson(otherId, other)) closeModal(); };
  const ub = $("#unblockHere"); if (ub) ub.onclick = async () => { try { await setBlocked(otherId, other, false); toast("Unblocked"); closeModal(); openEnquiry(id, l); } catch (x) { toast(x.message); } };
  let chatId = id;
  const listen = () => {
    if (unsub) unsub();
    unsub = S.be.listen(`enquiries/${chatId}/messages`, [], (rows) => {
      const c = $("#chat"); if (!c) return;
      rows.sort((a, b) => a.at - b.at);
      c.innerHTML = rows.length ? rows.map((m) => `<div class="msg ${m.from === S.user.uid ? "mine" : ""}">${esc(m.text)}${m.flag ? `<span class="flag" role="note">⚠ ${esc(m.flag)}</span>` : ""}<small>${m.from === S.user.uid ? "You" : esc(m.fromName)} · ${esc(dtStr(m.at))}</small></div>`).join("") : `<p class="muted small">No messages yet.</p>`;
      c.scrollTop = c.scrollHeight;
    }, (x) => toast(x.message));
    drawContactPanel($("#contactBox"), "enq:" + chatId, other);
  };
  S.onModalClose = () => { if (unsub) { unsub(); unsub = null; } };
  if (chatId) listen();
  if (!$("#chatForm")) return;
  $("#chatForm").onsubmit = async (ev) => {
    ev.preventDefault(); const t = $("#chatText").value.trim(); if (!t) return;
    if (!(await ensureVerified())) return;
    $("#chatText").value = "";
    try {
      const now = Date.now();
      if (!chatId) {
        chatId = await S.be.add("enquiries", { listingId: l.id, listingTitle: l.title, buyerId: S.user.uid, buyerName: S.profile.name, sellerId: l.providerId, sellerName: l.providerName || "Seller", createdAt: now, lastAt: now });
        listen();
      }
      await S.be.add(`enquiries/${chatId}/messages`, { from: S.user.uid, fromName: S.profile.name, text: t, at: now });
      S.be.update("enquiries/" + chatId, { lastAt: now }).catch(() => {});
    } catch (x) { toast(x.message); $("#chatText").value = t; }
  };
}

// List of chats for the Activity page.
export function chatsListHtml() {
  const sellerMode = S.mode === "seller";
  const es = [...(S.enquiries || [])].filter((e) => (e.sellerId === S.user.uid) === sellerMode).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
  return es.length ? `<div class="list">${es.map((e) => { const seller = e.sellerId === S.user.uid; return `<button class="row" data-enq="${esc(e.id)}" style="grid-template-columns:1fr auto">
      <div><b>${esc(e.listingTitle)}</b><div class="muted small">${seller ? `${esc(e.buyerName)} asked about your listing` : `You asked ${esc(e.sellerName)}`} · ${esc(dtStr(e.lastAt || e.createdAt))}</div></div>
      <span class="pill">${isBlocked(seller ? e.buyerId : e.sellerId) ? "Blocked" : seller ? "Selling" : "Buying"}</span></button>`; }).join("")}</div>`
    : `<div class="empty"><h3>No chats yet</h3><p class="muted">Open a listing and press "Ask the seller" to chat before you order.</p><a class="btn primary" href="#search">Find something</a></div>`;
}
export { go };
