import { cfg, S, $, esc, go, toast, closeModal, isAdmin, loadLoc } from "./core.js";
const modalOpen = () => !$("#modal").classList.contains("hide");
import { createLocalStore, createFirebaseStore } from "./store.js";
import { renderHome, renderSearch, openItem, refreshResults } from "./browse.js";
import { renderList } from "./list.js";
import { renderActivity, refreshActivity, openOrder, refreshOrder } from "./activity.js";
import { renderProfile, renderLogin, renderJoin, refreshProfile } from "./profile.js";
import { renderAdmin, refreshAdmin } from "./admin.js";

const ICONS = {
  home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  search: '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20 20-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  list: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  activity: '<path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  profile: '<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
let unsubs = [], knownRequests = null;

(async function boot() {
  $("#foot").textContent = `${cfg.appName || "AAT"} · ${cfg.fullName || "Anything Anywhere Anytime"} · Test version: payments are simulated and no real money moves.`;
  loadLoc();
  try { S.be = cfg.firebase ? await createFirebaseStore(cfg.firebase) : createLocalStore(); }
  catch (e) { console.error(e); S.be = createLocalStore(); toast("Couldn't connect to Firebase, so AAT is running in demo mode. Check config.js."); }
  if (S.be.mode === "demo") {
    $("#modeBanner").classList.remove("hide");
    $("#modeText").innerHTML = "<b>Demo mode.</b> Everything is saved only in this browser. Follow README Part 2 to share one marketplace with everyone.";
  }
  S.be.listen("listings", [], (rows) => { S.listings = rows; refresh("listings"); }, (e) => toast(e.message));
  S.be.listen("reviews", [], (rows) => { S.reviews = rows; refresh("reviews"); }, (e) => toast(e.message));
  S.be.onAuth(onAuth);
  window.addEventListener("hashchange", route);
  $("#modalClose").onclick = closeModal;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").classList.contains("hide")) closeModal(); });
})();

async function onAuth(u) {
  if (u && S.user && u.uid === S.user.uid) { S.user = u; return; }
  unsubs.forEach((f) => f()); unsubs = [];
  S.user = u; S.profile = null; S.priv = null; S.orders = []; S.suspended = false; knownRequests = null; S.activityRole = "consumer"; S.editingId = null;
  if (u) {
    try {
      const [p, pv, sus] = await Promise.all([S.be.get("profiles/" + u.uid), S.be.get("private/" + u.uid), S.be.get("suspensions/" + u.uid)]);
      S.profile = S.profile || p; S.priv = S.priv || pv; S.suspended = !!sus;
    } catch (e) { toast(e.message); }
    let asC = [], asP = [];
    const merge = () => {
      const m = new Map(); [...asC, ...asP].forEach((o) => m.set(o.id, o)); S.orders = [...m.values()];
      const req = S.orders.filter((o) => o.providerId === u.uid && o.status === "requested");
      if (knownRequests) req.filter((o) => !knownRequests.has(o.id)).forEach((o) => toast(`New request from ${o.consumerName}: ${o.listingTitle}`));
      knownRequests = new Set(req.map((o) => o.id));
      refresh("orders");
    };
    unsubs.push(S.be.listen("orders", [["consumerId", "==", u.uid]], (r) => { asC = r; merge(); }, (e) => toast(e.message)));
    unsubs.push(S.be.listen("orders", [["providerId", "==", u.uid]], (r) => { asP = r; merge(); }, (e) => toast(e.message)));
    if (S.joining) return renderNav();
  }
  route();
}

function cur() { return (location.hash || "#home").slice(1) || "home"; }
export function route() {
  renderNav();
  let r = cur();
  if (modalOpen()) closeModal();
  if (r.startsWith("item-")) { renderHome(); openItem(r.slice(5)); return; }
  if (r.startsWith("order-")) { if (!S.user) { S.after = r; return renderLogin(); } renderActivity(); openOrder(r.slice(6)); return; }
  if (["list", "activity", "profile", "admin"].includes(r) && !S.user) { S.after = r; return renderLogin(); }
  if (S.user && !S.profile && r !== "join") return renderJoin(true);
  if (r === "admin" && !isAdmin()) r = "home";
  const views = { home: renderHome, search: renderSearch, list: renderList, activity: renderActivity, profile: renderProfile, admin: renderAdmin, login: renderLogin, join: () => renderJoin(false) };
  (views[r] || renderHome)();
  window.scrollTo(0, 0);
}
window.addEventListener("aat:route", route);

function refresh(what) {
  renderNav();
  const r = cur();
  if (r === "home" || r.startsWith("item-")) { if (what === "listings" || what === "reviews") refreshResults(true); }
  if (r === "search") refreshResults(false);
  if (r === "activity" || r.startsWith("order-")) refreshActivity();
  if (r === "profile") refreshProfile();
  if (r === "admin") refreshAdmin(what);
  refreshOrder();
}

function actionCount() {
  if (!S.user) return 0;
  return S.orders.filter((o) => (o.providerId === S.user.uid && o.status === "requested") || (o.dispute && o.dispute.status === "open")).length;
}
function renderNav() {
  const r = cur().split("-")[0], n = actionCount();
  const dot = n ? ` <span class="badge-dot">${n}</span>` : "";
  const items = [["home", "Home"], ["search", "Search"], ["list", "List"], ["activity", "Activity"], ["profile", S.user ? "Profile" : "Log in"]];
  $("#bnav").innerHTML = items.map(([k, t]) => `<a href="#${k === "profile" && !S.user ? "login" : k}" class="${k}" ${r === k || (k === "profile" && r === "login") ? 'aria-current="page"' : ""}>
    <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${t}${k === "activity" ? dot : ""}</a>`).join("");
  const a = (h, t, cls = "btn ghost") => `<a class="${cls}" href="#${h}" ${r === h ? 'aria-current="page"' : ""}>${t}</a>`;
  $("#tnav").innerHTML = a("home", "Home") + a("search", "Search") +
    (S.user ? a("activity", "Activity" + dot) + a("profile", "Profile") + (isAdmin() ? a("admin", "Admin") : "") : a("login", "Log in", "btn")) +
    a("list", "+ List something", "btn primary");
}
export { esc, go };
