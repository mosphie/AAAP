import { cfg, S, $, esc, go, toast, closeModal, isAdmin, loadLoc, activeSuspension, getMode, setMode, isSeller } from "./core.js";
const modalOpen = () => !$("#modal").classList.contains("hide");
import { createLocalStore, createFirebaseStore, createSupabaseStore } from "./store.js";
import { renderHome, renderSearch, openItem, refreshResults } from "./browse.js";
import { renderList } from "./list.js";
import { renderActivity, refreshActivity, openOrder, refreshOrder } from "./activity.js";
import { renderProfile, renderLogin, renderJoin, refreshProfile, renderReaccept, welcomeTour, requiredAgreements, consentRows, saveConsents, renderUnsubscribe } from "./profile.js";
import { renderLegal, showStorageNotice, legalPage } from "./legal.js";
import { renderSell, refreshSell, sellerSetup } from "./sell.js";
import { openModal } from "./core.js";
import { renderAdmin, refreshAdmin } from "./admin.js";
import { renderMfaCode, changePasswordForm } from "./security.js";
import { startMonitoring } from "./monitor.js";
import { renderDashboard, refreshDashboard } from "./dashboard.js";

const ICONS = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  search: '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  list: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  activity: '<path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  sell: '<path d="M4 9h16l-1.2-4.2A1 1 0 0 0 17.8 4H6.2a1 1 0 0 0-1 .8zM5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  messages: '<path d="M4 5h16v11H8l-4 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  dashboard: '<path d="M5 20V11M12 20V5M19 20v-7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  profile: '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
let unsubs = [], knownRequests = null;

// Shown instead of the app when there is no database, so nothing is ever saved only in this browser.
function notConnected(title, detail) {
  // Legal pages (Terms, Privacy, delete-account…) must always be readable, even without the database.
  const showLegal = () => { const h = location.hash.slice(1); if (legalPage(h)) { renderLegal(h); return true; } return false; };
  window.addEventListener("hashchange", () => { if (!showLegal()) location.reload(); });
  if (showLegal()) return;
  $("#view").innerHTML = `<section class="page auth"><h1>${esc(title)}</h1><p class="muted">${esc(detail)}</p><button class="btn primary" type="button" id="retryDb">Try again</button></section>`;
  $("#retryDb").onclick = () => location.reload();
  const n = $("#tnav"), b = $("#bnav"); if (n) n.innerHTML = ""; if (b) b.innerHTML = "";
}

(async function boot() {
  $("#foot").innerHTML = `${esc(cfg.appName || "AAT")} · ${esc(cfg.fullName || "Anything Anywhere Anytime")} · Test version: payments are simulated and no real money moves.
    <nav aria-label="Legal"><a href="#terms">Terms</a><a href="#privacy">Privacy</a><a href="#community">Community rules</a><a href="#copyright">Copyright</a><a href="#cookies">Storage and tracking</a><a href="#delete-account">Delete account</a></nav>`;
  showStorageNotice();
  // Installable app (home-screen icon, opens full screen, works on poor connections).
  if (!window.Capacitor && "serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
  loadLoc();
  // Everything is saved in the database. Demo mode (data kept only in this browser) runs only if config.js allows it.
  const hasDb = !!((cfg.supabase && cfg.supabase.url && cfg.supabase.anonKey) || cfg.firebase);
  if (!hasDb && !cfg.allowDemo) return notConnected("AAT isn't connected to its database yet.", "The owner needs to add the Supabase Project URL and anon key to config.js (README Part 2, step 11).");
  try {
    S.be = cfg.supabase && cfg.supabase.url ? await createSupabaseStore(cfg.supabase)
      : cfg.firebase ? await createFirebaseStore(cfg.firebase) : createLocalStore();
  } catch (e) {
    console.error(e);
    if (!cfg.allowDemo) return notConnected("AAT can't reach its database right now.", "Check your internet connection and try again. Nothing was saved in this browser.");
    S.be = createLocalStore(); toast("Couldn't connect to the database, so AAT is running in demo mode. Check config.js.");
  }
  startMonitoring();
  if (S.be.mode === "demo") {
    $("#modeBanner").classList.remove("hide");
    $("#modeText").innerHTML = "<b>Demo mode.</b> Everything is saved only in this browser. Follow README Part 2 to share one marketplace with everyone.";
  }
  // If the guardian froze the platform (full lockdown), tell everyone instead of showing confusing errors.
  if (S.be.lockdownLevel) S.be.lockdownLevel().then((lv) => {
    if (lv !== "full") return;
    $("#modeBanner").classList.remove("hide");
    $("#modeText").innerHTML = "<b>AAT is paused for a security check.</b> You can browse, but listing, ordering and messages are switched off for now. Your details are safe.";
  }).catch(() => {});
  S.be.listen("listings", [], (rows) => { S.listings = rows; refresh("listings"); }, (e) => toast(e.message));
  S.be.listen("reviews", [], (rows) => { S.reviews = rows; refresh("reviews"); }, (e) => toast(e.message));
  if (S.be.mode === "demo") S.be.listen("suspensions", [], (rows) => { S.held = new Set(rows.filter(activeSuspension).map((x) => x.id)); refresh("listings"); }, () => {});
  S.be.onAuth(onAuth);
  window.addEventListener("hashchange", route);
  $("#modalClose").onclick = closeModal;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").classList.contains("hide")) closeModal(); });
})();

async function onAuth(u) {
  if (u && S.user && u.uid === S.user.uid) { S.user = u; return; }
  unsubs.forEach((f) => f()); unsubs = [];
  S.user = u; S.profile = null; S.priv = null; S.orders = []; S.suspended = false; knownRequests = null; S.activityRole = getMode() === "seller" ? "provider" : "consumer"; S.editingId = null;
  S.consents = []; S.consentsLoaded = false; S.tourShown = false; S.mfaPending = false; S.enquiries = [];
  S.isAdminEmail = !!u && (cfg.adminEmails || []).map((e) => e.toLowerCase()).includes(u.email);
  // Two-step sign-in: if this account has an authenticator app, nothing loads until the 6-digit code is entered.
  if (u && S.be.mfaNeeded) {
    try { S.mfaPending = await S.be.mfaNeeded(); } catch { S.mfaPending = false; }
    if (S.mfaPending) { renderNav(); return renderMfaCode(); }
  }
  if (u) {
    try {
      const [p, pv, sus] = await Promise.all([S.be.get("profiles/" + u.uid), S.be.get("private/" + u.uid), S.be.get("suspensions/" + u.uid)]);
      S.profile = S.profile || p; S.priv = S.priv || pv; S.suspension = sus; S.suspended = activeSuspension(sus);
      // Supabase: details typed at sign-up wait in the account until the email is confirmed and the person logs in.
      const pending = u.meta && u.meta.aatProfile;
      if (!S.profile && pending && pending.pub && pending.pub.name) {
        const at = pending.at || Date.now(), prof = { ...pending.pub, createdAt: at };
        await S.be.set("profiles/" + u.uid, prof); await S.be.set("private/" + u.uid, { ...(pending.priv || {}), email: u.email, addresses: [] }, true);
        if (pending.decisions) await saveConsents(consentRows(u.uid, pending.decisions, "signup", at));
        if (S.be.clearSignupData) S.be.clearSignupData();
        S.profile = prof; S.priv = { ...(pending.priv || {}), email: u.email, addresses: [] };
        toast(`Welcome to AAT, ${prof.name}!`);
      }
    } catch (e) { toast(e.message); }
    let asC = [], asP = [];
    const merge = () => {
      const m = new Map(); [...asC, ...asP].forEach((o) => m.set(o.id, o)); S.orders = [...m.values()];
      const req = S.orders.filter((o) => o.providerId === u.uid && o.status === "requested");
      if (knownRequests) req.filter((o) => !knownRequests.has(o.id)).forEach((o) => toast(`New request from ${o.consumerName}: ${o.listingTitle}`));
      knownRequests = new Set(req.map((o) => o.id));
      refresh("orders");
    };
    unsubs.push(S.be.listen("consents", [["userId", "==", u.uid]], (r) => { const first = !S.consentsLoaded; S.consents = r; S.consentsLoaded = true; if (first && !S.joining) route(); }, () => { S.consentsLoaded = true; }));
    unsubs.push(S.be.listen("orders", [["consumerId", "==", u.uid]], (r) => { asC = r; merge(); }, (e) => toast(e.message)));
    // "Ask the seller" chats I'm in, as buyer or seller. New chats from buyers pop up as a note.
    let eB = [], eS = [], knownChats = null;
    const mergeChats = () => {
      const m = new Map(); [...eB, ...eS].forEach((e) => m.set(e.id, e)); S.enquiries = [...m.values()];
      if (knownChats) eS.filter((e) => !knownChats.has(e.id)).forEach((e) => toast(`${e.buyerName} asked about ${e.listingTitle}`));
      knownChats = new Set(eS.map((e) => e.id)); refresh("orders");
    };
    unsubs.push(S.be.listen("enquiries", [["buyerId", "==", u.uid]], (r) => { eB = r; mergeChats(); }, () => {}));
    unsubs.push(S.be.listen("enquiries", [["sellerId", "==", u.uid]], (r) => { eS = r; mergeChats(); }, () => {}));
    unsubs.push(S.be.listen("orders", [["providerId", "==", u.uid]], (r) => { asP = r; merge(); }, (e) => toast(e.message)));
    if (S.joining) return renderNav();
    // Admins: warn straight away if the guardian found something serious or switched on a lockdown.
    S.secAlert = null;
    if (S.be.mode !== "demo" && isAdmin() && S.be.securityReport) S.be.securityReport().then((rep) => {
      if (!rep || S.user !== u) return;
      const locked = rep.lockdown && rep.lockdown.level && rep.lockdown.level !== "off";
      if (locked || rep.status === "critical") {
        S.secAlert = locked ? "lockdown" : "critical"; renderNav();
        toast(locked ? "AAT is in LOCKDOWN. Open Admin › Security & health." : "Security problem found. Open Admin › Security & health.");
      }
    }).catch(() => {});
  }
  route();
}

function cur() { return (location.hash || "#home").slice(1) || "home"; }
// Required agreements the person hasn't accepted in the current version (Terms changed since they last agreed).
function missingAgreements() {
  if (!S.user || !S.profile || !S.consentsLoaded) return [];
  const v = (cfg.legal || {}).termsVersion;
  return requiredAgreements().filter((a) => {
    const mine = (S.consents || []).filter((c) => c.doc === a.id).sort((x, y) => y.at - x.at)[0];
    return !mine || !mine.accepted || mine.version !== v;
  });
}
export function route() {
  renderNav();
  let r = cur();
  if (modalOpen()) closeModal();
  if (legalPage(r)) { renderLegal(r); window.scrollTo(0, 0); return; }
  if (S.mfaPending) return renderMfaCode();
  if (r === "unsubscribe") { if (!S.user || S.consentsLoaded || !S.profile) renderUnsubscribe(); return; }
  const missing = missingAgreements();
  if (missing.length && r !== "join") return renderReaccept(missing);
  if (S.user && S.profile && S.consentsLoaded && S.priv && !S.priv.onboardedAt && !S.tourShown) { S.tourShown = true; setTimeout(() => welcomeTour(openModal, closeModal), 50); }
  if (r.startsWith("item-")) { renderHome(); openItem(r.slice(5)); return; }
  if (r.startsWith("order-")) { if (!S.user) { S.after = r; return renderLogin(); } renderActivity(); openOrder(r.slice(6)); return; }
  if (["list", "activity", "profile", "admin", "dashboard", "sell", "messages"].includes(r) && !S.user) { S.after = r; return renderLogin(); }
  if ((r === "sell" || r === "list") && S.user && S.profile && !isSeller()) { renderHome(); sellerSetup(r); return; }
  if (r === "sell" && getMode() !== "seller") setMode("seller");
  if (r === "list" && S.user && getMode() !== "seller") { setMode("seller"); renderNav(); }
  if (S.user && !S.profile && r !== "join") return renderJoin(true);
  if (r === "admin" && !isAdmin()) r = "home";
  const views = { sell: renderSell, messages: () => { S.activityRole = "chats"; renderActivity(); }, home: renderHome, search: renderSearch, list: renderList, activity: renderActivity, profile: renderProfile, dashboard: renderDashboard, admin: renderAdmin, login: renderLogin, join: () => renderJoin(false) };
  (views[r] || renderHome)();
  window.scrollTo(0, 0);
}
window.addEventListener("aat:route", route);
window.addEventListener("aat:mfa-done", () => { const u = S.user; S.user = null; S.mfaPending = false; toast("Logged in"); onAuth(u); });
window.addEventListener("aat:recovery", () => changePasswordForm(true));
window.addEventListener("aat:welcome", () => { if (S.priv && !S.priv.onboardedAt && !S.tourShown) { S.tourShown = true; welcomeTour(openModal, closeModal); } });

function refresh(what) {
  renderNav();
  const r = cur();
  if (r === "home" || r.startsWith("item-")) { if (what === "listings" || what === "reviews") refreshResults(true); }
  if (r === "search") refreshResults(false);
  if (r === "activity" || r === "messages" || r.startsWith("order-")) refreshActivity();
  if (r === "sell") refreshSell();
  if (r === "profile") refreshProfile();
  if (r === "dashboard") refreshDashboard();
  if (r === "admin") refreshAdmin(what);
  refreshOrder();
}

function actionCount() {
  if (!S.user) return 0;
  const seller = getMode() === "seller";
  return S.orders.filter((o) => (seller && o.providerId === S.user.uid && o.status === "requested") || (o.dispute && o.dispute.status === "open"
    && (seller ? o.providerId === S.user.uid : o.consumerId === S.user.uid))).length;
}
// The Buying / Selling switch in the header.
function renderModeSwitch() {
  const box = $("#modeSw"); if (!box) return;
  if (!S.user || S.mfaPending || !S.profile) { box.innerHTML = ""; return; }
  if (!isSeller()) {
    box.innerHTML = `<button class="btn small startsell" type="button" id="startSell">Start selling</button>`;
    $("#startSell").onclick = () => sellerSetup(); return;
  }
  const m = getMode(), waiting = S.orders.filter((o) => o.providerId === S.user.uid && o.status === "requested").length;
  box.innerHTML = `<span class="seg modeseg" role="group" aria-label="Switch between buying and selling">
    <button type="button" data-mode="buyer" aria-pressed="${m === "buyer"}">Buying</button><button type="button" data-mode="seller" aria-pressed="${m === "seller"}">Selling${m === "buyer" && waiting ? ` <span class="badge-dot">${waiting}</span>` : ""}</button></span>`;
  box.onclick = (e) => {
    const b = e.target.closest("[data-mode]"); if (!b || b.dataset.mode === getMode()) return;
    setMode(b.dataset.mode);
    toast(getMode() === "seller" ? "Selling mode: your shop, orders and earnings" : "Buying mode: find things to buy, hire or book");
    go(getMode() === "seller" ? "sell" : "home");
  };
}
function renderNav() {
  const r = cur().split("-")[0], n = actionCount(), seller = !!S.user && getMode() === "seller";
  const dot = n ? ` <span class="badge-dot">${n}</span>` : "";
  renderModeSwitch();
  const brand = $(".brand"); if (brand) brand.setAttribute("href", seller ? "#sell" : "#home");
  const items = !S.user ? [["home", "Home"], ["search", "Search"], ["list", "List"], ["activity", "Activity"], ["profile", "Log in"]]
    : seller ? [["sell", "My shop"], ["activity", "Orders"], ["list", "List"], ["messages", "Messages"], ["profile", "Profile"]]
    : [["home", "Home"], ["search", "Search"], ["activity", "My orders"], ["messages", "Messages"], ["profile", "Profile"]];
  $("#bnav").innerHTML = items.map(([k, t]) => `<a href="#${k === "profile" && !S.user ? "login" : k}" class="${k}" ${r === k || (k === "profile" && r === "login") ? 'aria-current="page"' : ""}>
    <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${t}${k === "activity" ? dot : ""}</a>`).join("");
  const a = (h, t, cls = "btn ghost") => `<a class="${cls}" href="#${h}" ${r === h ? 'aria-current="page"' : ""}>${t}</a>`;
  if (S.mfaPending) { $("#tnav").innerHTML = ""; $("#bnav").innerHTML = ""; return; }
  $("#tnav").innerHTML = (seller ? a("sell", "My shop") + a("activity", "Orders" + dot) + a("messages", "Messages") + a("dashboard", "Earnings") : a("home", "Home") + a("search", "Search")) +
    (S.user ? (seller ? "" : a("activity", "My orders" + dot) + a("messages", "Messages") + a("dashboard", "Spending")) + a("profile", "Profile") + (isAdmin() ? a("admin", "Admin" + (S.secAlert ? ` <span class="badge-dot" style="background:#b42318" aria-label="security alert">!</span>` : "")) : "") + `<button class="btn ghost" type="button" id="navLogout">Log out</button>` : a("login", "Log in", "btn")) +
    (S.user && !seller ? "" : a("list", "+ List something", "btn primary"));
  const lo = $("#navLogout");
  if (lo) lo.onclick = async () => { try { await S.be.logout(); toast("Logged out"); go("home"); } catch (x) { toast(x.message); } };
}
export { esc, go };
