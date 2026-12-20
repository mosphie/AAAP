import { cfg, S, $, $$, esc, money, dateStr, dtStr, toast, TYPES, catName, priceLabel, ratingFor, itemRatingFor, audit, pct, activeSuspension } from "./core.js";
import { statusPill } from "./activity.js";
import { columnChart, barList, lastDays, lastWeeks, bucketSum } from "./charts.js";
import { drawLive, drawRadar } from "./watch.js";

const A = { orders: [], profiles: [], searches: [], suspensions: [], audit: [], reports: [], subscribed: false };
let tab = "overview";

function subscribe() {
  if (A.subscribed) return; A.subscribed = true;
  const on = (coll, key) => S.be.listen(coll, [], (rows) => { A[key] = rows; refreshAdmin(); }, (e) => toast(e.message));
  on("orders", "orders"); on("profiles", "profiles"); on("searches", "searches"); on("suspensions", "suspensions"); on("audit", "audit"); on("reports", "reports");
}

export function renderAdmin() {
  subscribe();
  $("#view").innerHTML = `<section class="page"><h1>Admin dashboard</h1>
    <p class="muted">${S.be.mode === "demo" ? "Demo mode: shows data saved in this browser. Everyone signed in can open Admin in demo mode." : "Only accounts listed in adminEmails can open this page."}</p>
    <div class="tabs" role="tablist" id="atabs">${[["overview", "Overview"], ["live", "Live"], ["radar", "Risk radar"], ["security", "Security & health"], ["users", "Users"], ["listings", "Listings"], ["reports", "Reports"], ["orders", "Transactions"], ["disputes", "Disputes"], ["searches", "Searches"], ["audit", "Audit log"]]
      .map(([k, t]) => `<button class="tab" role="tab" data-t="${k}" aria-selected="${tab === k}">${t}</button>`).join("")}</div>
    <div id="mfaWarn"></div><div id="atab"></div></section>`;
  if (S.be.mfaState) S.be.mfaState().then((st) => {
    if (st.current !== "aal2" && $("#mfaWarn")) $("#mfaWarn").innerHTML = `<div class="banner" style="margin:12px 0;border-radius:12px;padding:12px 14px"><b>Turn on two-step sign-in to use admin.</b> The database refuses admin actions until you log in with a code from an authenticator app. Go to <a href="#profile">Profile › Settings › Sign-in and security</a>.</div>`;
  }).catch(() => {});
  // Colour the Security tab as soon as the page opens, so problems are visible from any tab.
  if (S.be.securityReport) S.be.securityReport().then((r) => markSecurityTab(r)).catch(() => {});
  $("#atabs").onclick = (e) => { const b = e.target.closest(".tab"); if (!b) return; tab = b.dataset.t; SEC.loaded = 0; $$("#atabs .tab").forEach((x) => x.setAttribute("aria-selected", x === b)); refreshAdmin(); };
  refreshAdmin();
}

export function refreshAdmin() {
  const box = $("#atab"); if (!box) return;
  if (tab === "security") return drawSecurity(box);
  if (tab === "live") { if (!box.querySelector("#liveRefresh")) drawLive(box, A); return; }
  if (tab === "radar") { if (!box.querySelector("#radarRefresh")) drawRadar(box, A); return; }
  clearInterval(SEC.timer); SEC.timer = null;
  const O = A.orders, L = S.listings, P = A.profiles, susById = new Map(A.suspensions.filter(activeSuspension).map((s) => [s.id, s])), sus = new Set(susById.keys());
  const sum = (a, k) => a.reduce((t, o) => t + (o[k] || 0), 0);
  const done = O.filter((o) => o.status === "completed");
  if (tab === "overview") {
    const activeL = L.filter((l) => l.status === "active");
    const providers = new Set(activeL.map((l) => l.providerId)).size;
    const closed = O.filter((o) => ["cancelled", "declined", "refunded"].includes(o.status)).length;
    const disputes = O.filter((o) => o.dispute).length;
    const searches = A.searches.length, hits = A.searches.filter((s) => s.results > 0).length;
    const buyers = {}; done.forEach((o) => (buyers[o.consumerId] = (buyers[o.consumerId] || 0) + 1));
    const repeat = Object.values(buyers).filter((n) => n > 1).length, anyBuyer = Object.keys(buyers).length;
    const week = Date.now() - 7 * 864e5, month = Date.now() - 30 * 864e5;
    const kp = (label, n, sub, hot) => `<div class="stat ${hot ? "hot" : ""}"><div class="muted">${label}</div><div class="n">${n}</div><div class="small">${sub || ""}</div></div>`;
    const pctOf = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
    const byType = Object.keys(TYPES).map((t) => { const d = done.filter((o) => o.type === t); return { t, n: d.length, gmv: sum(d, "subtotal"), rev: sum(d, "platformRevenue") }; });
    const zero = {}; A.searches.filter((s) => !s.results && s.q).forEach((s) => { const k = s.q.toLowerCase().trim(); zero[k] = (zero[k] || 0) + 1; });
    const zeroTop = Object.entries(zero).sort((a, b) => b[1] - a[1]).slice(0, 8);
    box.innerHTML = `<div class="stats">
      ${kp("AAT revenue", money(sum(done, "platformRevenue")), `${money(sum(done, "commission"))} seller commission${sum(done, "serviceFee") ? ` + ${money(sum(done, "serviceFee"))} buyer fees` : ""}`, true)}
      ${kp("Gross merchandise value", money(sum(done, "subtotal")), `${done.length} completed transactions`)}
      ${kp("Avg transaction", done.length ? money(sum(done, "subtotal") / done.length) : "–", `revenue per transaction ${done.length ? money(sum(done, "platformRevenue") / done.length) : "–"}`)}
      ${kp("Registered users", P.length, `${P.filter((p) => p.createdAt > week).length} this week · ${P.filter((p) => p.createdAt > month).length} this month`)}
      ${kp("Active providers", providers, `${activeL.length} active listings`)}
      ${kp("Search success rate", pctOf(hits, searches), `${searches} searches · ${searches - hits} with no results`)}
      ${kp("Search → transaction", pctOf(O.length, searches), "orders per logged search")}
      ${kp("Cancellation rate", pctOf(closed, O.length), `${closed} of ${O.length} orders`)}
      ${kp("Dispute rate", pctOf(disputes, O.length), `${O.filter((o) => o.dispute?.status === "open").length} open`)}
      ${kp("Repeat customers", pctOf(repeat, anyBuyer), `${repeat} of ${anyBuyer} buyers came back`)}
    </div>
    <div class="charts">
      ${columnChart({ title: "AAT revenue per day, last 14 days", rows: bucketSum(lastDays(14), done, (o) => o.completedAt || o.updatedAt || o.createdAt, (o) => o.platformRevenue || 0), fmt: (v) => money(v), note: "completed orders" })}
      ${barList({ title: "AAT revenue by transaction type", rows: byType.map((x) => ({ label: TYPES[x.t].label, value: x.rev, extra: `${x.n} completed · GMV ${money(x.gmv)}` })), fmt: (v) => money(v), note: "all time" })}
      ${columnChart({ title: "Orders placed per day, last 14 days", rows: bucketSum(lastDays(14), O, (o) => o.createdAt), note: "all statuses" })}
      ${columnChart({ title: "New members per week, last 8 weeks", rows: bucketSum(lastWeeks(8), P, (p) => p.createdAt), note: "weeks start Monday" })}
      ${columnChart({ title: "Searches per day, last 14 days", rows: bucketSum(lastDays(14), A.searches, (x) => x.at), note: `${searches - hits} found nothing (all time)` })}
      ${barList({ title: "Listings by status", rows: [["active", "Active"], ["paused", "Paused"], ["review", "Waiting for review"], ["removed", "Removed"]].map(([k, t]) => ({ label: t, value: L.filter((l) => (l.status || "active") === k).length })), note: "right now" })}
    </div>
    <div class="row2" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div><h2>By transaction type</h2><table><thead><tr><th>Type</th><th class="num">Completed</th><th class="num">GMV</th><th class="num">AAT revenue</th></tr></thead><tbody>
        ${byType.map((x) => `<tr><td>${TYPES[x.t].label}</td><td class="num">${x.n}</td><td class="num">${money(x.gmv)}</td><td class="num">${money(x.rev)}</td></tr>`).join("")}</tbody></table></div>
      <div><h2>Searches with no results</h2><p class="muted small" style="margin-top:0">Supply gaps: things people wanted that nobody nearby has listed.</p>
        ${zeroTop.length ? `<table><tbody>${zeroTop.map(([q, n]) => `<tr><td>${esc(q)}</td><td class="num">${n}×</td></tr>`).join("")}</tbody></table>` : `<p class="muted">None yet.</p>`}</div></div>`;
    return;
  }
  if (tab === "users") {
    box.innerHTML = P.length ? `<div class="scroll"><table><thead><tr><th>Name</th><th>Suburb</th><th>Joined</th><th class="num">Listings</th><th class="num">Orders</th><th>Rating</th><th>Status</th><th></th></tr></thead><tbody>${[...P].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((p) => {
      const r = ratingFor(p.id), s = sus.has(p.id);
      return `<tr><td>${esc(p.name)}${p.isBusiness ? ` <span class="pill">Business</span>` : ""}</td><td>${esc(p.suburb)}</td><td class="nowrap">${esc(dateStr(p.createdAt))}</td><td class="num">${L.filter((l) => l.providerId === p.id).length}</td>
        <td class="num">${O.filter((o) => o.consumerId === p.id || o.providerId === p.id).length}</td><td>${r.count ? r.avg.toFixed(1) + " ★ (" + r.count + ")" : "–"}</td>
        <td>${s ? (() => { const x = susById.get(p.id); return x.auto === "ban" ? `<span class="st cancelled">Banned (ratings)</span>` : x.auto === "hold" ? `<span class="st cancelled">On hold until ${esc(dateStr(x.until))}</span>` : x.auto === "security" ? `<span class="st cancelled" title="${esc(x.reason || "")}">Security lock until ${esc(dateStr(x.until))}</span>` : `<span class="st cancelled">Suspended</span>`; })() : `<span class="st completed">Active</span>`}</td>
        <td><button class="btn small ${s ? "" : "danger"}" data-sus="${esc(p.id)}" data-on="${s ? 0 : 1}">${s ? "Reinstate" : "Suspend"}</button></td></tr>`;
    }).join("")}</tbody></table></div>` : `<p class="muted">No users yet.</p>`;
    box.onclick = async (e) => {
      const b = e.target.closest("[data-sus]"); if (!b) return;
      const id = b.dataset.sus, on = b.dataset.on === "1", p = P.find((x) => x.id === id);
      if (on) { const why = prompt(`Reason for suspending ${p?.name}:`); if (why === null) return; await S.be.set("suspensions/" + id, { reason: why, by: S.user.uid, at: Date.now() }); audit("suspend_user", id, why); }
      else { await S.be.del("suspensions/" + id); audit("reinstate_user", id); }
      toast(on ? "User suspended" : "User reinstated");
    };
    return;
  }
  if (tab === "listings") {
    box.innerHTML = L.length ? `<div class="scroll"><table><thead><tr><th>Listing</th><th>Type</th><th>Category</th><th>Provider</th><th>Price</th><th>Posted</th><th>Status</th><th></th></tr></thead><tbody>${[...L].sort((a, b) => (a.status === "review" ? -1 : 0) - (b.status === "review" ? -1 : 0) || (b.createdAt || 0) - (a.createdAt || 0)).map((l) => `<tr>
      <td><a href="#item-${esc(l.id)}">${esc(l.title)}</a></td><td>${TYPES[l.type]?.short}</td><td>${esc(catName(l.category))}${l.consumable ? " · consumable" : ""}</td><td>${esc(l.providerName)}</td><td class="nowrap">${priceLabel(l)}</td><td class="nowrap">${esc(dateStr(l.createdAt))}</td>
      <td>${l.status === "active" ? `<span class="st completed">Live</span>` : l.status === "removed" ? `<span class="st cancelled">Removed</span>` : l.status === "review" ? `<span class="st dispute">Needs review</span>` : `<span class="st requested">Paused</span>`}</td>
      <td class="nowrap">${l.status === "review" ? `<button class="btn small" data-l="${esc(l.id)}" data-s="active">Approve</button> ` : ""}${l.status === "removed" ? `<button class="btn small" data-l="${esc(l.id)}" data-s="active">Restore</button>` : `<button class="btn small danger" data-l="${esc(l.id)}" data-s="removed">Remove</button>`}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No listings yet.</p>`;
    box.onclick = async (e) => {
      const b = e.target.closest("[data-l]"); if (!b) return;
      const why = b.dataset.s === "removed" ? prompt("Reason for removing (e.g. prohibited item, copied photos):") : "approved or restored";
      if (why === null) return;
      await S.be.update("listings/" + b.dataset.l, { status: b.dataset.s, moderation: why, updatedAt: Date.now() });
      audit(b.dataset.s === "removed" ? "remove_listing" : "restore_listing", b.dataset.l, why); toast("Listing updated");
    };
    return;
  }
  if (tab === "reports") {
    const rs = [...A.reports].sort((a, b) => (a.status === "open" ? -1 : 1) - (b.status === "open" ? -1 : 1) || b.at - a.at);
    box.innerHTML = rs.length ? `<div class="list">${rs.map((r) => { const l = L.find((x) => x.id === r.listingId); return `<div class="row" style="grid-template-columns:1fr;cursor:default"><div>
      <b>${esc(r.reason)}</b> · <a href="#item-${esc(r.listingId)}">${esc(r.listingTitle)}</a> <span class="st ${r.status === "open" ? "dispute" : "completed"}">${esc(r.status)}</span>
      <div class="muted small">${esc(dtStr(r.at))} · listing ${l ? esc(l.status) : "deleted"}</div>${r.details ? `<p style="margin:6px 0">${esc(r.details)}</p>` : ""}
      ${r.status === "open" ? `<div class="pills"><button class="btn small danger" data-rp="${esc(r.id)}" data-act="remove">Remove listing</button><button class="btn small" data-rp="${esc(r.id)}" data-act="dismiss">Dismiss</button></div>` : r.outcome ? `<div class="small">Outcome: ${esc(r.outcome)}</div>` : ""}</div></div>`; }).join("")}</div>`
      : `<div class="empty"><h3>No reports</h3></div>`;
    box.onclick = async (e) => {
      const b = e.target.closest("[data-rp]"); if (!b) return;
      const r = A.reports.find((x) => x.id === b.dataset.rp), now = Date.now();
      if (b.dataset.act === "remove") {
        if (L.find((x) => x.id === r.listingId)) await S.be.update("listings/" + r.listingId, { status: "removed", moderation: r.reason, updatedAt: now });
        await S.be.update("reports/" + r.id, { status: "closed", outcome: "Listing removed", closedAt: now });
        audit("remove_listing", r.listingId, "report: " + r.reason);
      } else {
        await S.be.update("reports/" + r.id, { status: "closed", outcome: "Dismissed", closedAt: now });
        audit("dismiss_report", r.id, r.reason);
      }
      toast("Report closed");
    };
    return;
  }
  if (tab === "orders") {
    box.innerHTML = O.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Item</th><th>Type</th><th>Customer</th><th>Provider</th><th>Status</th><th class="num">Customer paid</th><th class="num">Provider gets</th><th class="num">AAT revenue</th><th></th></tr></thead><tbody>${[...O].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((o) => `<tr>
      <td class="nowrap">${esc(dateStr(o.createdAt))}</td><td>${esc(o.listingTitle)}</td><td>${TYPES[o.type]?.short}</td><td>${esc(o.consumerName)}</td><td>${esc(o.providerName)}</td><td>${statusPill(o)}</td>
      <td class="num">${money(o.total)}</td><td class="num">${money(o.providerPayout)}</td><td class="num">${money(o.platformRevenue)}</td>
      <td>${["accepted", "handedover", "completed"].includes(o.status) ? `<button class="btn small" data-refund="${esc(o.id)}">Refund</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No transactions yet.</p>`;
    box.onclick = (e) => { const b = e.target.closest("[data-refund]"); if (b) refund(b.dataset.refund); };
    return;
  }
  if (tab === "disputes") {
    const ds = O.filter((o) => o.dispute).sort((a, b) => (a.dispute.status === "open" ? -1 : 1) - (b.dispute.status === "open" ? -1 : 1) || b.dispute.at - a.dispute.at);
    box.innerHTML = ds.length ? `<p class="small muted">Buyers and sellers sort out returns and refunds between themselves: AAT is not a party to the deal. Use this list to spot scams, safety issues and rule breaking, and close reports once the members have arranged it.</p><div class="list">${ds.map((o) => `<div class="row" style="grid-template-columns:1fr;cursor:default"><div>
      <b>${esc(o.dispute.reason)}</b> · ${esc(o.listingTitle)} <span class="st ${o.dispute.status === "open" ? "dispute" : "completed"}">${esc(o.dispute.status)}</span>
      <div class="muted small">Reported by ${esc(o.dispute.byName)} (${esc(o.dispute.by)}) · ${esc(dtStr(o.dispute.at))} · ${esc(o.consumerName)} ↔ ${esc(o.providerName)} · order ${money(o.total)}</div>
      <p style="margin:6px 0">${esc(o.dispute.text)}</p>
      ${o.handoverNote || o.returnNote ? `<div class="small muted">Handover: ${esc(o.handoverNote || "–")} · Return: ${esc(o.returnNote || "–")}</div>` : ""}
      ${o.dispute.resolution ? `<div class="small">Resolution: ${esc(o.dispute.resolution)}</div>` : ""}
      ${o.dispute.status === "open" ? `<div class="pills" style="margin-top:8px"><button class="btn small" data-res="${esc(o.id)}">Close: members arranged it</button><button class="btn small danger" data-res="${esc(o.id)}" data-refund="1">Cancel and refund (scam or safety only)</button></div>` : ""}
      </div></div>`).join("")}</div>` : `<div class="empty"><h3>No problems reported</h3></div>`;
    box.onclick = async (e) => {
      const b = e.target.closest("[data-res]"); if (!b) return;
      const o = O.find((x) => x.id === b.dataset.res), note = prompt("Resolution note (shared with both parties):"); if (note === null) return;
      const now = Date.now();
      await S.be.update("orders/" + o.id, { dispute: { ...o.dispute, status: "resolved", resolution: note, resolvedAt: now }, ...(b.dataset.refund ? { status: "refunded" } : {}), updatedAt: now,
        history: [...(o.history || []), { at: now, by: "admin", text: `AAT resolved the problem${b.dataset.refund ? " · customer refunded (simulated)" : ""}: ${note}` }] });
      audit("resolve_dispute", o.id, (b.dataset.refund ? "refund · " : "") + note); toast("Dispute resolved");
    };
    return;
  }
  if (tab === "searches") {
    const ss = [...A.searches].sort((a, b) => b.at - a.at).slice(0, 200);
    box.innerHTML = ss.length ? `<div class="scroll"><table><thead><tr><th>When</th><th>Search</th><th>Type</th><th class="num">Results</th></tr></thead><tbody>${ss.map((s) => `<tr><td class="nowrap">${esc(dtStr(s.at))}</td><td>${esc(s.q)}</td><td>${esc(s.type)}</td><td class="num" style="${s.results ? "" : "color:var(--bad);font-weight:600"}">${esc(s.results)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No searches logged yet.</p>`;
    return;
  }
  if (tab === "audit") {
    const au = [...A.audit].sort((a, b) => b.at - a.at);
    box.innerHTML = au.length ? `<div class="scroll"><table><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead><tbody>${au.map((x) => `<tr><td class="nowrap">${esc(dtStr(x.at))}</td><td>${esc(x.byEmail)}</td><td>${esc(x.action)}</td><td><code>${esc(x.target)}</code></td><td>${esc(x.detail)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">No admin actions yet.</p>`;
  }
}

async function refund(id) {
  const o = A.orders.find((x) => x.id === id); if (!o) return;
  const why = prompt(`Refund ${money(o.total)} to ${o.consumerName}? Reason:`); if (why === null) return;
  const now = Date.now();
  await S.be.update("orders/" + id, { status: "refunded", updatedAt: now, history: [...(o.history || []), { at: now, by: "admin", text: `Refunded by AAT (simulated): ${why}` }] });
  audit("refund_order", id, why); toast("Order refunded");
}


/* ---------------- Security & health (owner's monitor) ---------------- */
const SEC = { loaded: 0, timer: null, busy: false };
const dayLabel = (d) => new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString(cfg.locale || "en-AU", { day: "numeric", month: "short" });
const COLOR = { ok: "var(--ok)", warning: "var(--warn)", critical: "var(--bad)" };
const ICON = { ok: "✓", warning: "!", critical: "✕" };
const EVENT_NAMES = {
  lockdown: "LOCKDOWN switched on", lockdown_lifted: "Lockdown lifted", account_locked_by_guardian: "Guardian locked an account",
  scam_listing: "Listing hidden (possible scam)", scam_message: "Scam-like message flagged", unsafe_file_removed: "Unsafe file deleted",
  guardian_fixed: "Guardian repaired the setup",
  signup: "New sign-up", email_confirmed: "Email confirmed", login: "Member login", admin_login: "ADMIN login",
  email_changed: "Account email changed", password_changed: "Password changed", user_banned: "User banned",
  account_deleted: "Account deleted", two_step_added: "Two-step sign-in turned on", two_step_removed: "Two-step sign-in removed",
  admin_viewed_private: "Admin viewed private details", admin_access_denied: "Admin function refused", account_locked: "Account locked (wrong passwords)",
};
function markSecurityTab(r) {
  const t = $('#atabs [data-t="security"]'); if (!t || !r) return;
  t.innerHTML = `Security & health <span aria-label="${esc(r.status)}" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${COLOR[r.status] || COLOR.warning};margin-left:4px"></span>`;
}
async function drawSecurity(box) {
  if (!SEC.timer) SEC.timer = setInterval(() => { if (tab === "security" && $("#atab")) { SEC.loaded = 0; drawSecurity($("#atab")); } else { clearInterval(SEC.timer); SEC.timer = null; } }, 60000);
  if (SEC.loaded && Date.now() - SEC.loaded < 55000 && $("#secBox")) return;   // live data updates don't refetch the report
  if (SEC.busy) return; SEC.busy = true;
  if (!$("#secBox")) box.innerHTML = `<div id="secBox"><p class="muted">Running the security check…</p></div>`;
  let r = null, err = "";
  try { r = S.be.securityReport ? await S.be.securityReport() : null; } catch (x) { err = x.message; }
  SEC.busy = false; SEC.loaded = Date.now();
  const out = $("#secBox"); if (!out || tab !== "security") return;
  if (!r) { out.innerHTML = `<div class="empty"><h3>Security report not available</h3><p class="muted">${esc(err || "Only admins who logged in with two-step sign-in can see it. Turn it on in Profile › Settings, then log out and in again.")}</p></div>`; return; }
  markSecurityTab(r);
  S.secAlert = r.lockdown && r.lockdown.level && r.lockdown.level !== "off" ? "lockdown" : r.status === "critical" ? "critical" : null;
  const P = r.performance || {};
  const L = r.lockdown || {}, locked = L.level && L.level !== "off", scan = r.scan || null, notices = r.notices || [];
  const findingText = (f) => esc(f.fix || f.alert || f.locked || f.quarantined || "") + (f.what ? ` <span class="muted small">(${esc(f.what)})</span>` : "");
  const pill = (st) => `<span style="display:inline-flex;align-items:center;gap:6px;font-weight:700;color:${COLOR[st] || COLOR.warning}"><span aria-hidden="true">${ICON[st] || "!"}</span>${esc(st === "ok" ? "OK" : String(st).toUpperCase())}</span>`;
  const head = { ok: "All clear. No signs of attack and the setup is locked down.", warning: "Something needs a look. See the items marked WARNING.", critical: "Act now. See the items marked CRITICAL, and the steps at the bottom." }[r.status] || "";
  const ms = (v) => (v == null ? "–" : v >= 1000 ? (v / 1000).toFixed(1) + " s" : Math.round(v) + " ms");
  out.innerHTML = `
    <div style="border:2px solid ${COLOR[r.status] || COLOR.warning};border-radius:14px;padding:14px 16px;margin:12px 0;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between">
      <div><div style="font-size:20px">${pill(r.status)}</div><div>${esc(head)}</div><div class="muted small">Checked ${esc(dtStr(new Date(r.generated_at).getTime()))} · rechecks every minute while open${r.demo ? "" : " · guardian alerts by chat or email if you set up supabase-guardian.sql"}</div></div>
      <button class="btn" id="secRefresh" type="button">Check now</button></div>
    ${locked ? `<div role="alert" style="border:2px solid #b42318;background:#fef3f2;border-radius:14px;padding:14px 16px;margin:12px 0">
      <b style="color:#b42318;font-size:18px">⛔ LOCKDOWN is ON (${esc(L.level === "full" ? "everything frozen" : "admin powers off")})</b>
      <p style="margin:6px 0">${esc(L.reason || "")}${L.at ? ` · since ${esc(dtStr(new Date(L.at).getTime()))}` : ""}</p>
      <p class="small" style="margin:0">Admin actions and private details stay switched off until the owner unlocks. <b>If this was you:</b> sign in to the Supabase dashboard › SQL Editor › run <code>select vault_security.unlock('checked, it was me');</code>. <b>If it wasn't you:</b> change your Supabase and AAT passwords, sign out all users in Authentication › Users, then unlock.</p></div>` : ""}
    <h2>24/7 guardian</h2>
    ${r.demo ? `<p class="muted">The guardian runs inside Supabase. It starts once you connect Supabase and run <code>supabase-guardian.sql</code>.</p>` : `
    <div class="stats">
      <div class="stat"><div class="muted">Guardian</div><div class="n" style="font-size:20px">${r.guardian ? pill("ok").replace(">OK<", ">On<") : pill("warning").replace(">WARNING<", ">Off<")}</div><div class="small">${r.guardian ? "scans every 5 minutes" : "run supabase-guardian.sql to turn it on"}</div></div>
      <div class="stat"><div class="muted">Last scan</div><div class="n" style="font-size:20px">${esc(r.scan_at ? dtStr(new Date(r.scan_at).getTime()) : "never")}</div><div class="small">${scan ? esc((scan.findings || []).length) + " finding(s), " + esc(scan.fixed || 0) + " fixed" : ""}</div></div></div>
    ${scan && (scan.findings || []).length ? `<ul class="small">${scan.findings.map((f) => `<li>${findingText(f)}</li>`).join("")}</ul>` : r.guardian ? `<p class="muted small">Last scan found nothing wrong.</p>` : ""}
    <button class="btn small" id="secScan" type="button"${r.guardian ? "" : " disabled"}>Scan now</button> <span id="scanMsg" class="small muted"></span>
    <h3 style="margin-top:18px">Alerts sent to admins</h3>
    ${notices.length ? `<div class="scroll"><table><thead><tr><th>When</th><th>Level</th><th>Alert</th><th>Sent to</th></tr></thead><tbody>
      ${notices.map((n) => `<tr><td class="nowrap">${esc(dtStr(new Date(n.at).getTime()))}</td><td>${pill(n.severity === "info" ? "ok" : n.severity)}</td><td>${esc(n.title)}</td><td class="small">${esc(n.sentTo || "")}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">No alerts yet.</p>`}`}
    <h2>Setup checks</h2>
    <div class="scroll"><table><thead><tr><th>Status</th><th>Check</th><th>Detail</th></tr></thead><tbody>
      ${(r.checks || []).map((c) => `<tr><td class="nowrap">${pill(c.status)}</td><td>${esc(c.label)}</td><td class="small">${esc(c.detail)}</td></tr>`).join("")}</tbody></table></div>
    ${(r.signals || []).length ? `<h2>Signs of attack or abuse</h2>
    <div class="scroll"><table><thead><tr><th>Status</th><th>What</th><th class="num">Count</th><th>Why it matters</th></tr></thead><tbody>
      ${r.signals.map((x) => `<tr><td class="nowrap">${pill(x.status)}</td><td>${esc(x.label)}</td><td class="num">${esc(x.value)}</td><td class="small">${esc(x.detail)}</td></tr>`).join("")}</tbody></table></div>` : ""}
    ${(r.daily || []).length ? `<div class="charts">
      ${columnChart({ title: "Security events per day, last 14 days", rows: r.daily.map((d) => ({ label: dayLabel(d.day), value: d.events })), note: "sign-ups, logins, changes" })}
      ${columnChart({ title: "Warnings and critical events per day", rows: r.daily.map((d) => ({ label: dayLabel(d.day), value: d.alerts })), note: "should usually be 0" })}
      ${columnChart({ title: "Average page load per day", rows: r.daily.map((d) => ({ label: dayLabel(d.day), value: d.avg_load_ms || 0 })), fmt: (v) => (v >= 1000 ? (v / 1000).toFixed(1) + " s" : Math.round(v) + " ms"), note: "lower is better", summary: "average" })}
      ${columnChart({ title: "App errors per day", rows: r.daily.map((d) => ({ label: dayLabel(d.day), value: d.errors })), note: "from members' browsers" })}
    </div>` : ""}
    <h2>App performance (last 24 hours)</h2>
    <div class="stats">
      <div class="stat"><div class="muted">Page loads</div><div class="n">${esc(P.loads_24h ?? "–")}</div><div class="small">anonymous reports</div></div>
      <div class="stat"><div class="muted">Average load time</div><div class="n">${esc(ms(P.avg_load_ms))}</div><div class="small">95% load within ${esc(ms(P.p95_load_ms))}</div></div>
      <div class="stat"><div class="muted">Slow database calls</div><div class="n">${esc(P.slow_calls_24h ?? "–")}</div><div class="small">over 2.5 seconds</div></div>
      <div class="stat"><div class="muted">Database size</div><div class="n">${esc(P.db_size_mb == null ? "–" : P.db_size_mb + " MB")}</div><div class="small">Free plan limit 500 MB</div></div></div>
    <div class="row2" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div><h3>Most common app errors</h3>${(P.top_errors || []).length ? `<table><tbody>${P.top_errors.map((e) => `<tr><td class="small">${esc(e.label)}</td><td class="num">${esc(e.count)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No errors reported.</p>`}</div>
      <div><h3>Slowest database queries</h3>${(P.slow_queries || []).length ? `<table><tbody>${P.slow_queries.map((q) => `<tr><td class="small"><code>${esc(q.query)}</code></td><td class="num nowrap">${esc(q.mean_ms)} ms · ${esc(q.calls)}×</td></tr>`).join("")}</tbody></table>` : `<p class="muted">None recorded yet.</p>`}</div></div>
    <h2>Security events</h2>
    ${(r.events || []).length ? `<div class="scroll"><table><thead><tr><th>When</th><th>Event</th><th>Level</th><th>Account</th></tr></thead><tbody>
      ${r.events.map((e) => `<tr><td class="nowrap">${esc(dtStr(new Date(e.at).getTime()))}</td><td>${esc(EVENT_NAMES[e.kind] || e.kind)}${e.detail && e.detail.function ? ` <span class="muted small">(${esc(e.detail.function)}${e.detail.email ? ", " + esc(e.detail.email) : ""})</span>` : ""}${e.detail && e.detail.target ? ` <span class="muted small">(member <code>${esc(String(e.detail.target).slice(0, 8))}</code>)</span>` : ""}</td><td>${pill(e.severity === "info" ? "ok" : e.severity).replace(">OK<", ">info<")}</td><td><code>${esc(e.user ? String(e.user).slice(0, 8) : "–")}</code></td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">${r.demo ? "Security events are recorded once AAT is connected to Supabase." : "No events yet."}</p>`}
    <details style="margin-top:16px"><summary><b>If something is CRITICAL: what to do</b></summary><ol class="small">
      <li><b>Admin email changed, admin two-step removed, or an admin login you don't recognise:</b> in Supabase, open Authentication › Users, find the account and choose <i>Sign out user</i> or ban it. Then reset its password and turn two-step back on.</li>
      <li><b>Many views of private details:</b> check the Audit log tab for who did it. If it wasn't you, follow step 1 for that admin and remove them from <code>admin_emails()</code>.</li>
      <li><b>A table unlocked, or vaults opened:</b> the guardian locks them again within 5 minutes and tells you. If safety rules are missing, run <code>supabase.sql</code> again; it restores every rule (the guardian keeps running).</li>
      <li><b>Lockdown is on:</b> see the red box at the top. Only the owner can lift it, from the Supabase SQL Editor.</li>
      <li><b>A member was locked by the guardian:</b> look at the reason in the alerts list. If it was a false alarm, reinstate them in the Users tab.</li>
      <li><b>Password guessing or bot sign-ups:</b> turn on CAPTCHA (README Part 2, step 13) and lower the Authentication › Rate Limits.</li>
      <li><b>You think the secret key leaked:</b> Project Settings › API Keys › create a new secret key and delete the old one. The app never uses it, so nothing breaks.</li>
      <li><b>Personal data may have been taken:</b> under Australia's Notifiable Data Breaches scheme you must assess it quickly and, if serious harm is likely, tell the OAIC and the people affected. Write down what happened and when.</li></ol></details>`;
  $("#secRefresh").onclick = () => { SEC.loaded = 0; drawSecurity(box); };
  const sb = $("#secScan");
  if (sb) sb.onclick = async () => {
    sb.disabled = true; $("#scanMsg").textContent = "Scanning…";
    try { const res = await S.be.runSecurityScan(); $("#scanMsg").textContent = res ? `Done: ${(res.findings || []).length} finding(s), ${res.fixed || 0} fixed.` : "Not allowed."; SEC.loaded = 0; setTimeout(() => drawSecurity(box), 800); }
    catch (x) { $("#scanMsg").textContent = x.message; sb.disabled = false; }
  };
}
