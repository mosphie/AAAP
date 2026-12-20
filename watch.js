// Admin "Live" and "Risk radar" tabs: what's happening on AAT right now, and which accounts show signs of misuse.
import { S, $, esc, money, dtStr, toast, ratingFor, buyerRatingFor, activeSuspension, audit } from "./core.js";
import { columnChart, lastDays, bucketSum } from "./charts.js";

const W = { data: null, at: 0, busy: false, timer: null };
async function load(force) {
  if (W.busy || (!force && W.data && Date.now() - W.at < 25000)) return W.data;
  W.busy = true;
  try { W.data = S.be.adminWatch ? await S.be.adminWatch() : null; } catch (x) { W.data = { error: x.message }; }
  W.busy = false; W.at = Date.now();
  return W.data;
}
function autoRefresh(tabName, draw, box, A) {
  clearInterval(W.timer);
  W.timer = setInterval(() => {
    const cur = document.querySelector('#atabs [aria-selected="true"]');
    if (!cur || cur.dataset.t !== tabName || !document.body.contains(box)) { clearInterval(W.timer); W.timer = null; return; }
    load(true).then(() => draw(box, A, true));
  }, 30000);
}
const tile = (label, value, sub, hot) => `<div class="stat${hot ? " hot" : ""}"><div class="muted">${label}</div><div class="n">${value ?? "–"}</div>${sub ? `<div class="small">${sub}</div>` : ""}</div>`;
const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const when = (o) => o.createdAt || 0;

/* ---------------- LIVE ---------------- */
export async function drawLive(box, A, quiet) {
  if (!quiet) box.innerHTML = `<p class="muted">Loading live activity…</p>`;
  const w = await load(!quiet) || {}, L = w.live || {}, t0 = today0();
  const O = A.orders, open = O.filter((o) => ["requested", "accepted", "active", "inProgress"].includes(o.status));
  const ordersToday = O.filter((o) => when(o) >= t0), listingsToday = S.listings.filter((l) => (l.createdAt || 0) >= t0);
  const revToday = O.filter((o) => o.status === "completed" && (o.completedAt || 0) >= t0).reduce((t, o) => t + (o.platformRevenue || 0), 0);
  const names = new Map(A.profiles.map((p) => [p.id, p.name]));
  // one stream of what members are doing, newest first
  const feed = [
    ...O.slice().sort((a, b) => when(b) - when(a)).slice(0, 15).map((o) => ({ at: when(o), icon: "🛒", text: `${esc(o.consumerName || "A member")} ${o.type === "rent" ? "requested to hire" : o.type === "service" ? "booked" : "ordered"} <b>${esc(o.listingTitle || "an item")}</b> · ${money(o.total || 0)}`, tag: o.status })),
    ...S.listings.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 12).map((l) => ({ at: l.createdAt || 0, icon: "🏷️", text: `${esc(l.providerName || "A seller")} listed <b>${esc(l.title)}</b>`, tag: l.status })),
    ...A.reports.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 8).map((r) => ({ at: r.at || 0, icon: "🚩", text: `Report on <b>${esc(r.listingTitle || "a listing")}</b>: ${esc(r.reason || "")}`, tag: r.status, warn: r.status === "open" })),
    ...(w.feed || []).map((e) => ({ at: new Date(e.at).getTime(), icon: e.severity === "critical" ? "⛔" : "⚠️", text: `Security: ${esc(String(e.kind).replace(/_/g, " "))}${e.uid ? ` · ${esc(names.get(e.uid) || "member " + String(e.uid).slice(0, 8))}` : ""}`, tag: e.severity, warn: true })),
  ].filter((x) => x.at).sort((a, b) => b.at - a.at).slice(0, 30);
  box.innerHTML = `<div class="pills" style="justify-content:space-between;align-items:center;margin-top:10px">
      <div><span class="livedot" aria-hidden="true"></span> <b>Live</b> <span class="muted small">updates every 30 seconds${w.at ? ` · checked ${esc(dtStr(new Date(w.at).getTime()))}` : ""}</span></div>
      <button class="btn small" type="button" id="liveRefresh">Refresh now</button></div>
    ${w.demo ? `<p class="hint">Demo mode: visit counts are from this browser only. Connect Supabase for platform-wide live numbers.</p>` : ""}
    ${w.error ? `<p class="hint">${esc(w.error)}</p>` : ""}
    <div class="stats" style="margin-top:12px">
      ${tile("Visits, last 15 min", L.visits_15m, `${L.visits_1h ?? "–"} in the last hour`, true)}
      ${tile("Signed in, last hour", L.signins_1h, `${L.signups_today ?? "–"} new members today`)}
      ${tile("Orders today", ordersToday.length, `${open.length} in progress now`)}
      ${tile("New listings today", listingsToday.length, `${S.listings.filter((l) => l.status === "active").length} live in total`)}
      ${tile("Chats today", L.chats_today, `${L.messages_1h ?? "–"} messages in the last hour`)}
      ${tile("AAT revenue today", money(revToday), "seller commission")}
      ${tile("App errors, last hour", L.errors_1h, L.errors_1h > 20 ? "higher than usual" : "normal")}
      ${tile("Security alerts, 24 h", L.security_24h, L.security_24h ? "see Risk radar" : "all quiet")}
    </div>
    ${columnChart({ title: "Orders per day, last 14 days", rows: bucketSum(lastDays(14), O, when, () => 1), fmt: (v) => String(v) })}
    <h2>What's happening</h2>
    ${feed.length ? `<div class="list">${feed.map((f) => `<div class="row" style="cursor:default;grid-template-columns:auto 1fr auto${f.warn ? ";border-color:color-mix(in srgb,var(--warn) 45%,var(--line))" : ""}">
        <div class="mini" aria-hidden="true">${f.icon}</div><div>${f.text}<div class="muted small">${esc(dtStr(f.at))}</div></div><span class="pill">${esc(f.tag || "")}</span></div>`).join("")}</div>`
      : `<p class="muted">Nothing yet. Activity appears here as members join, list and order.</p>`}`;
  $("#liveRefresh").onclick = () => { W.at = 0; drawLive(box, A); };
  if (!quiet) autoRefresh("live", drawLive, box, A);
}

/* ---------------- RISK RADAR ---------------- */
// Each sign of misuse adds points. The score only flags accounts for a human to look at; it never punishes anyone by itself.
const WEIGHT = { scam_message: [12, "scam-like message"], scam_listing: [10, "listing flagged as a possible scam"], unsafe_file_removed: [6, "unsafe file uploaded"],
  admin_access_denied: [8, "tried admin-only functions"], email_changed: [2, "changed email"], two_step_removed: [2, "removed two-step sign-in"] };
export function riskScores(A, w) {
  const by = new Map(), add = (uid, pts, why) => { if (!uid) return; const r = by.get(uid) || { uid, score: 0, reasons: [] }; r.score += pts; r.reasons.push(why); by.set(uid, r); };
  for (const s of (w && w.signals) || []) { const [pts, why] = WEIGHT[s.kind] || [3, s.kind]; add(s.uid, Math.min(pts * s.n, pts * 4), `${s.n}× ${why}`); }
  for (const uid of (w && w.locked) || []) add(uid, 20, "locked by the 24/7 guardian");
  const month = Date.now() - 30 * 864e5, day = Date.now() - 864e5;
  const reports = new Map(); A.reports.filter((r) => (r.at || 0) > month).forEach((r) => reports.set(r.providerId, (reports.get(r.providerId) || 0) + 1));
  reports.forEach((n, uid) => add(uid, Math.min(8 * n, 32), `${n} report${n > 1 ? "s" : ""} from members`));
  const ids = new Set([...A.profiles.map((p) => p.id), ...by.keys()]);
  for (const uid of ids) {
    const r = ratingFor(uid), rb = buyerRatingFor(uid);
    if (r.count >= 3 && r.avg < 2.5) add(uid, 10, `low seller rating (${r.avg.toFixed(1)}★)`);
    if (rb.count >= 3 && rb.avg < 2.5) add(uid, 6, `low buyer rating (${rb.avg.toFixed(1)}★)`);
    const mine = A.orders.filter((o) => o.providerId === uid && (o.createdAt || 0) > month);
    const cancelled = mine.filter((o) => ["cancelled", "declined"].includes(o.status) && o.acceptedAt).length;
    if (cancelled >= 3) add(uid, 2 * cancelled, `cancelled ${cancelled} accepted orders`);
    const disputes = A.orders.filter((o) => (o.providerId === uid || o.consumerId === uid) && o.dispute && o.dispute.status === "open").length;
    if (disputes) add(uid, 5 * disputes, `${disputes} open dispute${disputes > 1 ? "s" : ""}`);
    const newListings = S.listings.filter((l) => l.providerId === uid && (l.createdAt || 0) > day).length;
    if (newListings > 15) add(uid, 8, `${newListings} listings in 24 hours`);
    const ordersDay = A.orders.filter((o) => o.consumerId === uid && (o.createdAt || 0) > day).length;
    if (ordersDay > 10) add(uid, 8, `${ordersDay} orders in 24 hours`);
    const p = A.profiles.find((x) => x.id === uid);
    if (p && p.createdAt && Date.now() - p.createdAt < 3 * 864e5 && newListings >= 5) add(uid, 6, "brand-new account listing a lot");
  }
  return [...by.values()].filter((r) => r.score > 0).map((r) => ({ ...r, level: r.score >= 30 ? "high" : r.score >= 12 ? "medium" : "low" }))
    .sort((a, b) => b.score - a.score);
}
export async function drawRadar(box, A, quiet) {
  if (!quiet) box.innerHTML = `<p class="muted">Scanning accounts…</p>`;
  const w = await load(!quiet) || {};
  const rows = riskScores(A, w), sus = new Map(A.suspensions.filter(activeSuspension).map((s) => [s.id, s]));
  const name = (uid) => (A.profiles.find((p) => p.id === uid) || {}).name || "Member " + String(uid).slice(0, 8);
  const n = { high: rows.filter((r) => r.level === "high").length, medium: rows.filter((r) => r.level === "medium").length };
  const COL = { high: "var(--bad)", medium: "var(--warn)", low: "var(--muted)" };
  box.innerHTML = `<div class="pills" style="justify-content:space-between;align-items:center;margin-top:10px">
      <div><b>Risk radar</b> <span class="muted small">signs of hacking, scams and misuse in the last 30 days · updates every 30 seconds</span></div>
      <button class="btn small" type="button" id="radarRefresh">Scan now</button></div>
    <div class="stats" style="margin-top:12px">
      ${tile("High risk", n.high, "look at these first", n.high > 0)}
      ${tile("Medium risk", n.medium, "keep an eye on")}
      ${tile("Accounts with any signal", rows.length, `of ${A.profiles.length} members`)}
      ${tile("Locked by the guardian", ((w.locked) || []).length, "last 30 days")}</div>
    <p class="hint">The score adds up warning signs (scam-like messages, reports, probing admin functions, bot-like bursts, low ratings, cancellations). It only <b>flags</b> accounts: nothing happens to a member until an admin decides. Check the reasons before acting.</p>
    ${rows.length ? `<div class="scroll"><table><thead><tr><th>Member</th><th>Risk</th><th>Why</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.slice(0, 40).map((r) => `<tr><td><b>${esc(name(r.uid))}</b><div class="muted small">${esc(String(r.uid).slice(0, 8))}…</div></td>
        <td class="nowrap"><span style="font-weight:800;color:${COL[r.level]}">${r.level === "high" ? "⛔ High" : r.level === "medium" ? "⚠️ Medium" : "Low"}</span><div class="muted small">score ${r.score}</div></td>
        <td class="small">${r.reasons.map(esc).join("<br>")}</td>
        <td class="small">${sus.has(r.uid) ? `<span class="st cancelled">${esc(sus.get(r.uid).auto === "security" ? "Security lock" : sus.get(r.uid).auto === "hold" ? "On hold" : "Suspended")}</span>` : "Active"}</td>
        <td class="nowrap">${sus.has(r.uid) ? `<button class="btn small" type="button" data-unsus="${esc(r.uid)}">Reinstate</button>` : `<button class="btn small" type="button" data-sus="${esc(r.uid)}">Suspend</button>`}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty"><h3>All clear</h3><p class="muted">No account shows signs of misuse right now.</p></div>`}`;
  $("#radarRefresh").onclick = () => { W.at = 0; drawRadar(box, A); };
  box.onclick = async (e) => {
    const s = e.target.closest("[data-sus]"), u = e.target.closest("[data-unsus]");
    try {
      if (s) { const why = prompt(`Reason for suspending ${name(s.dataset.sus)}:`, "Signs of misuse (Risk radar)"); if (why === null) return;
        await S.be.set("suspensions/" + s.dataset.sus, { reason: why, by: S.user.uid, at: Date.now() }); audit("suspend_user", s.dataset.sus, why); toast("Suspended"); }
      if (u) { await S.be.del("suspensions/" + u.dataset.unsus); audit("reinstate_user", u.dataset.unsus); toast("Reinstated"); }
    } catch (x) { toast(x.message); }
  };
  if (!quiet) autoRefresh("radar", drawRadar, box, A);
}
