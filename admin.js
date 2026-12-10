import { cfg, S, $, $$, esc, money, dateStr, dtStr, toast, TYPES, catName, priceLabel, ratingFor, audit, pct } from "./core.js";
import { statusPill } from "./activity.js";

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
    <div class="tabs" role="tablist" id="atabs">${[["overview", "Overview"], ["users", "Users"], ["listings", "Listings"], ["reports", "Reports"], ["orders", "Transactions"], ["disputes", "Disputes"], ["searches", "Searches"], ["audit", "Audit log"]]
      .map(([k, t]) => `<button class="tab" role="tab" data-t="${k}" aria-selected="${tab === k}">${t}</button>`).join("")}</div>
    <div id="mfaWarn"></div><div id="atab"></div></section>`;
  if (S.be.mfaState) S.be.mfaState().then((st) => {
    if (st.current !== "aal2" && $("#mfaWarn")) $("#mfaWarn").innerHTML = `<div class="banner" style="margin:12px 0;border-radius:12px;padding:12px 14px"><b>Turn on two-step sign-in to use admin.</b> The database refuses admin actions until you log in with a code from an authenticator app. Go to <a href="#profile">Profile › Settings › Sign-in and security</a>.</div>`;
  }).catch(() => {});
  $("#atabs").onclick = (e) => { const b = e.target.closest(".tab"); if (!b) return; tab = b.dataset.t; $$("#atabs .tab").forEach((x) => x.setAttribute("aria-selected", x === b)); refreshAdmin(); };
  refreshAdmin();
}

export function refreshAdmin() {
  const box = $("#atab"); if (!box) return;
  const O = A.orders, L = S.listings, P = A.profiles, sus = new Set(A.suspensions.map((s) => s.id));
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
      ${kp("AAT revenue", money(sum(done, "platformRevenue")), `${money(sum(done, "commission"))} commission + ${money(sum(done, "serviceFee"))} service fees`, true)}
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
        <td>${s ? `<span class="st cancelled">Suspended</span>` : `<span class="st completed">Active</span>`}</td>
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
    box.innerHTML = ds.length ? `<div class="list">${ds.map((o) => `<div class="row" style="grid-template-columns:1fr;cursor:default"><div>
      <b>${esc(o.dispute.reason)}</b> · ${esc(o.listingTitle)} <span class="st ${o.dispute.status === "open" ? "dispute" : "completed"}">${esc(o.dispute.status)}</span>
      <div class="muted small">Reported by ${esc(o.dispute.byName)} (${esc(o.dispute.by)}) · ${esc(dtStr(o.dispute.at))} · ${esc(o.consumerName)} ↔ ${esc(o.providerName)} · order ${money(o.total)}</div>
      <p style="margin:6px 0">${esc(o.dispute.text)}</p>
      ${o.handoverNote || o.returnNote ? `<div class="small muted">Handover: ${esc(o.handoverNote || "–")} · Return: ${esc(o.returnNote || "–")}</div>` : ""}
      ${o.dispute.resolution ? `<div class="small">Resolution: ${esc(o.dispute.resolution)}</div>` : ""}
      ${o.dispute.status === "open" ? `<div class="pills" style="margin-top:8px"><button class="btn small" data-res="${esc(o.id)}">Resolve, no refund</button><button class="btn small danger" data-res="${esc(o.id)}" data-refund="1">Resolve with refund</button></div>` : ""}
      </div></div>`).join("")}</div>` : `<div class="empty"><h3>No disputes</h3></div>`;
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
