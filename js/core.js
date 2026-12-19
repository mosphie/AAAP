// Shared state, settings, money/fees, location, search and small UI helpers.
export const cfg = window.AAT_CONFIG || {};
export const S = {
  be: null, user: null, profile: null, priv: null, suspended: false,
  listings: [], orders: [], reviews: [],
  loc: null, // {lat, lng, label}
  search: { q: "", type: "all", radius: 0, when: "any", cat: "all", min: "", max: "", delivery: false, collection: false, condition: "any", rating: 0, sort: "best", view: "list" },
  activityRole: "consumer",
};

/* ---------------- catalogue ---------------- */
export const TYPES = {
  rent: { label: "Hire", sellLabel: "Hire out an item", short: "Hire", verb: "Request booking" },
  buy: { label: "Buy", sellLabel: "Sell an item", short: "Buy", verb: "Place order" },
  service: { label: "Services", sellLabel: "Offer a service", short: "Service", verb: "Request booking" },
};
export const CATS = [
  { id: "groceries", name: "Groceries & food", consumable: true },
  { id: "drinks", name: "Drinks", consumable: true },
  { id: "household", name: "Household essentials", consumable: true },
  { id: "bbq", name: "BBQ & party", consumable: true },
  { id: "baby", name: "Baby & family" },
  { id: "tools", name: "Tools & equipment" },
  { id: "electronics", name: "Electronics" },
  { id: "outdoor", name: "Outdoor & sport" },
  { id: "home", name: "Home & furniture" },
  { id: "clothing", name: "Clothing" },
  { id: "toys", name: "Toys & games" },
  { id: "vehicles", name: "Vehicles & transport" },
  { id: "cleaning", name: "Cleaning", service: true },
  { id: "garden", name: "Garden & lawn", service: true },
  { id: "moving", name: "Moving & assembly", service: true },
  { id: "maintenance", name: "Home maintenance", service: true },
  { id: "events", name: "Events & photography", service: true },
  { id: "other", name: "Other" },
];
export const catName = (id) => (CATS.find((c) => c.id === id) || { name: "Other" }).name;
export const CONDITIONS = ["New", "Excellent", "Good", "Used"];
export const AVAIL = { now: "Available now", "30m": "Within 30 min", "1h": "Within 1 hour", tonight: "Tonight", tomorrow: "Tomorrow", dates: "Selected dates" };
export const RATE_UNITS = { hour: "hour", day: "day", week: "week", job: "job" };
const UNIT_HOURS = { hour: 1, day: 24, week: 168 };

/* ---------------- helpers ---------------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const img = (s) => (typeof s === "string" && s.startsWith("data:image/") ? s : "");
export const money = (c) => new Intl.NumberFormat(cfg.locale || "en-AU", { style: "currency", currency: cfg.currency || "AUD" }).format((c || 0) / 100);
export const cents = (v) => Math.round(parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")) * 100) || 0;
export const dateStr = (ms) => (ms ? new Date(ms).toLocaleDateString(cfg.locale || "en-AU", { day: "numeric", month: "short", year: "numeric" }) : "");
export const dtStr = (ms) => (ms ? new Date(ms).toLocaleString(cfg.locale || "en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
export const initial = (n) => esc((n || "?").trim().charAt(0).toUpperCase());
export const pct = (r) => Math.round(r * 1000) / 10 + "%";
export const isAdmin = () => !!S.user && (S.be?.mode === "demo" || (cfg.adminEmails || []).map((e) => e.toLowerCase()).includes(S.user.email));
export const localInput = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };

export function priceLabel(l) {
  const p = money(l.price);
  if (l.type === "rent") return `${p} / ${RATE_UNITS[l.rateUnit] || "day"}`;
  if (l.type === "service") return l.rateUnit === "hour" ? `${p} / hour` : `${p} fixed`;
  return l.unit ? `${p} / ${esc(l.unit)}` : p;
}

/* ---------------- fees ---------------- */
export function rentalUnits(l, start, end) {
  const hours = (end - start) / 3.6e6;
  if (!(hours > 0)) return 0;
  return Math.max(1, Math.ceil(hours / (UNIT_HOURS[l.rateUnit] || 24) - 1e-9));
}
export function quote(l, units, method) {
  const cr = Number(cfg.commissionRate ?? 0.1), sr = Number(cfg.serviceFeeRate ?? 0), min = sr > 0 ? Number(cfg.minServiceFeeCents || 0) : 0;
  const subtotal = (l.price || 0) * units;
  const deliveryFee = method === "delivery" ? l.deliveryFee || 0 : 0;
  const sf = Math.round(subtotal * sr), serviceFee = sf < min ? min : sf;
  const commission = Math.round(subtotal * cr);
  return { subtotal, deliveryFee, serviceFee, commission, total: subtotal + deliveryFee + serviceFee,
    providerPayout: subtotal - commission + deliveryFee, platformRevenue: serviceFee + commission };
}

/* ---------------- location ---------------- */
export function km(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371, r = (x) => (x * Math.PI) / 180, dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const distLabel = (d) => (d == null ? "" : d < 1 ? `${Math.max(100, Math.round(d * 10) * 100)} m` : `${d < 10 ? d.toFixed(1) : Math.round(d)} km`);
export const fuzz = (x) => Math.round(x * 200) / 200; // ~500 m grid: approximate, never the exact home
export function saveLoc(loc) { S.loc = loc; try { localStorage.setItem("aat.loc", JSON.stringify(loc)); } catch {} }
export function loadLoc() { try { S.loc = JSON.parse(localStorage.getItem("aat.loc")) || null; } catch { S.loc = null; } }
export function locate() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("Your browser can't share location. Type your suburb instead."));
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Current location" }),
      () => rej(new Error("Location permission was blocked. Type your suburb or postcode instead.")),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
}
export async function geocode(text) {
  const q = String(text || "").trim(); if (!q) throw new Error("Type a suburb or postcode.");
  let cache = {}; try { cache = JSON.parse(localStorage.getItem("aat.geo") || "{}"); } catch {}
  if (cache[q.toLowerCase()]) return cache[q.toLowerCase()];
  const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=au&q=" + encodeURIComponent(q));
  if (!r.ok) throw new Error("Couldn't look up that place right now. Try again in a moment.");
  const j = await r.json();
  if (!j.length) throw new Error(`Couldn't find "${q}". Try a suburb name with its state, like "Newtown NSW".`);
  const loc = { lat: +j[0].lat, lng: +j[0].lon, label: q };
  cache[q.toLowerCase()] = loc; try { localStorage.setItem("aat.geo", JSON.stringify(cache)); } catch {}
  return loc;
}

/* ---------------- ratings ---------------- */
// Seller rating: buyers' ratings of this person as a seller. (Ratings they got as a buyer are separate.)
const avgOf = (rs, k) => (rs.length ? { avg: rs.reduce((t, r) => t + (r[k] || 0), 0) / rs.length, count: rs.length } : { avg: 0, count: 0 });
export function ratingFor(uid) { return avgOf(S.reviews.filter((r) => r.revieweeId === uid && r.role !== "provider"), "rating"); }
export function buyerRatingFor(uid) { return avgOf(S.reviews.filter((r) => r.revieweeId === uid && r.role === "provider"), "rating"); }
export function itemRatingFor(listingId) { return avgOf(S.reviews.filter((r) => r.listingId === listingId && r.itemRating), "itemRating"); }
export const RULES = { minReviews: 3, holdBelow: 2.5, holdDays: 30, banAfterHolds: 3, banWindowDays: 365, hideItemBelow: 2, ...(cfg.ratings || {}) };
// A suspension is active if it has no end date (ban or admin suspension) or ends in the future.
export const activeSuspension = (s) => !!s && (!s.until || s.until > Date.now());
export const stars = (avg, count) => (count ? `<span class="stars" aria-label="${avg.toFixed(1)} out of 5">★ ${avg.toFixed(1)} <span class="muted">(${count})</span></span>` : `<span class="muted small">New</span>`);

/* ---------------- availability ---------------- */
export const isAvailNow = (l) => l.online !== false && ["now", "30m", "1h"].includes(l.availability);
export const isAvailToday = (l) => l.online !== false && ["now", "30m", "1h", "tonight"].includes(l.availability);
export const availLabel = (l) => (l.online === false ? "Not available right now" : AVAIL[l.availability] || "Ask provider");
export const inStock = (l) => l.type !== "buy" || (l.quantity || 0) > 0;

/* ---------------- natural-language search ---------------- */
const STOP = new Set("i im i'm need a an the for me near nearby someone who can could to my in at of available availability within km kms minutes minute mins hour hours collect pick up pickup get want looking some any please today tonight now tomorrow asap urgently urgent this weekend saturday sunday monday tuesday wednesday thursday friday hire rent rental borrow buy purchase under below less than cheap with delivery deliver delivered and or is it be".split(" "));
export function parseQuery(text) {
  const t = String(text || "").toLowerCase();
  const out = { words: [], hints: [] };
  const radius = t.match(/within\s*(\d+(?:\.\d+)?)\s*(km|k|kilomet)/);
  if (radius) { out.radius = +radius[1]; out.hints.push(`within ${radius[1]} km`); }
  if (/\bnear me\b|\bnearby\b|\bclose by\b/.test(t)) { out.nearMe = true; out.hints.push("near you"); if (!out.radius) out.radius = 10; }
  if (/\b(now|asap|urgent(ly)?|right away)\b|within\s*\d+\s*min/.test(t)) { out.when = "now"; out.hints.push("available now"); }
  else if (/\b(today|tonight)\b/.test(t)) { out.when = "today"; out.hints.push("available today"); }
  else if (/\btomorrow\b/.test(t)) out.hints.push("for tomorrow");
  if (/\b(hire|rent|rental|borrow)\b/.test(t)) { out.type = "rent"; out.hints.push("to hire"); }
  else if (/\bsomeone (who|to)\b|\bservice\b/.test(t)) { out.type = "service"; out.hints.push("a service"); }
  else if (/\b(buy|purchase)\b/.test(t)) { out.type = "buy"; out.hints.push("to buy"); }
  const under = t.match(/(?:under|below|less than|max)\s*\$?\s*(\d+)/);
  if (under) { out.max = under[1]; out.hints.push(`under $${under[1]}`); }
  if (/\bdeliver(y|ed)?\b/.test(t)) { out.delivery = true; out.hints.push("delivered"); }
  out.words = t.replace(/within\s*\d+(\.\d+)?\s*\w*/g, " ").replace(/(under|below|less than|max)\s*\$?\s*\d+/g, " ")
    .split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w))
    .map((w) => (w.length > 4 && w.endsWith("es") && !w.endsWith("ses") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
  return out;
}

export function scoreListing(l, words, here) {
  let rel = 0;
  if (words.length) {
    const title = (l.title || "").toLowerCase(), cat = catName(l.category).toLowerCase(), desc = (l.description || "").toLowerCase();
    for (const w of words) { if (title.includes(w)) rel += 5; else if (cat.includes(w)) rel += 3; else if (desc.includes(w)) rel += 1; }
    if (!rel) return null;
  }
  const d = km(here, l);
  const r = ratingFor(l.providerId);
  let s = rel;
  if (d != null) s += 6 / (1 + d);
  if (isAvailNow(l)) s += 3; else if (isAvailToday(l)) s += 1.5;
  if (r.count) s += (r.avg - 3) * 0.8;
  if ((l.photos || []).length) s += 0.5;
  if ((l.description || "").length > 40) s += 0.3;
  return { score: s, dist: d };
}

/* ---------------- UI helpers ---------------- */
let toastT;
export function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.remove("hide"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hide"), 3500); }
export function busy(btn, on, label) {
  if (!btn) return;
  if (on) { btn.dataset.l = btn.textContent; btn.textContent = label || "Saving…"; btn.disabled = true; }
  else { if (btn.dataset.l) btn.textContent = btn.dataset.l; btn.disabled = false; }
}
export const go = (h) => { if (location.hash === "#" + h) window.dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = h; };
export function openModal(html) {
  $("#modalBody").innerHTML = html; $("#modal").classList.remove("hide"); document.body.style.overflow = "hidden"; $("#modalClose").focus();
}
export function closeModal() { $("#modal").classList.add("hide"); document.body.style.overflow = ""; if (S.onModalClose) { const f = S.onModalClose; S.onModalClose = null; f(); } }
// Photos: re-drawing on a canvas drops all hidden metadata (EXIF, including GPS location).
// Listing photos also get a small "AAT · name" mark, which discourages copying.
export async function compress(file, max = 800, q = 0.7, mark = "") {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = url; });
    const s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
    c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    const g = c.getContext("2d");
    g.drawImage(im, 0, 0, c.width, c.height);
    if (mark) {
      const fs = Math.max(12, Math.round(c.width / 34));
      g.font = `600 ${fs}px Inter, system-ui, sans-serif`; g.textAlign = "right"; g.textBaseline = "bottom";
      g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = 4; g.fillStyle = "rgba(255,255,255,0.78)";
      g.fillText(mark, c.width - fs * 0.6, c.height - fs * 0.5);
    }
    return c.toDataURL("image/jpeg", q);
  } finally { URL.revokeObjectURL(url); }
}
// Perceptual fingerprint (dHash, 64 bits as 16 hex characters): near-identical photos give near-identical hashes,
// even after resizing, re-compressing or adding a small watermark.
export async function photoHash(src) {
  const im = new Image(); await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = src; });
  const c = document.createElement("canvas"); c.width = 9; c.height = 8;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0, 9, 8);
  const d = g.getImageData(0, 0, 9, 8).data, lum = (x, y) => { const i = (y * 9 + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; };
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += lum(x, y) > lum(x + 1, y) ? "1" : "0";
  let hex = ""; for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}
export function hamming(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let n = 0; for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1; } }
  return n;
}
export const PHOTO_MATCH = 6; // hashes this close (or closer) count as the same photo
export const audit = (action, target, detail) => S.be.add("audit", { action, target, detail: detail || "", by: S.user.uid, byEmail: S.user.email, at: Date.now() }).catch(() => {});

/* ---------------- login rule LOG-02: verified email before transacting ---------------- */
export async function ensureVerified(errEl) {
  if (!S.user || S.be.mode !== "live" || S.user.verified) return true;
  try { const u = await S.be.refreshUser(); if (u) S.user = u; } catch {}
  if (S.user.verified) return true;
  const msg = `Please verify your email first. We sent a link to ${S.user.email}: open it, then try again. (Profile › Details can resend it.)`;
  if (errEl) errEl.textContent = msg; else toast(msg);
  return false;
}

/* ---------------- what other members see (profile privacy) ---------------- */
// Hidden details are taken OFF the public profile and kept in your private (encrypted) details,
// so the database itself never shows them to others.
const PUBLIC_KEYS = ["name", "suburb", "postcode", "bio", "website", "isBusiness", "businessName", "createdAt", "credentials", "seller", "sellerSince"];
export const HIDE_GROUPS = { area: ["suburb", "postcode"], bio: ["bio", "website"], business: ["businessName"], credentials: ["credentials"] };
const groupOf = (k) => Object.keys(HIDE_GROUPS).find((g) => HIDE_GROUPS[g].includes(k));
export const profilePrivacy = () => ({ visibility: "public", hide: {}, ...((S.priv && S.priv.profilePrivacy) || {}) });
// My full profile, including the details I've hidden from others (for my own screens).
export const myProfile = () => ({ ...((S.priv && S.priv.hiddenProfile) || {}), ...(S.profile || {}) });
export async function publishProfile(patch = {}, privacy = profilePrivacy()) {
  const all = { ...myProfile(), ...patch }, pub = {}, hid = {};
  for (const k of PUBLIC_KEYS) {
    if (all[k] === undefined || all[k] === "" || all[k] === null) continue;
    const g = groupOf(k);
    if (g && privacy.hide && privacy.hide[g]) hid[k] = all[k]; else pub[k] = all[k];
  }
  if (!pub.name) pub.name = all.name || "Member";
  pub.visibility = privacy.visibility === "contacts" ? "contacts" : "public";
  await S.be.set("profiles/" + S.user.uid, pub);
  await S.be.set("private/" + S.user.uid, { hiddenProfile: hid, profilePrivacy: privacy }, true);
  S.profile = pub; S.priv = { ...(S.priv || {}), hiddenProfile: hid, profilePrivacy: privacy };
}

/* ---------------- blocking ---------------- */
// Blocking works both ways: no chats, orders, messages or contact sharing between you, and you
// stop seeing their listings. The database enforces it, and nobody else can see who you blocked.
export const isBlocked = (uid) => !!uid && ((S.priv && S.priv.blocked) || []).includes(uid);
export async function setBlocked(uid, name, on) {
  const pv = S.priv || {}, names = { ...(pv.blockedNames || {}) };
  let list = (pv.blocked || []).filter((x) => x !== uid);
  if (on) { list = [...list, uid]; names[uid] = String(name || "A member").slice(0, 40); } else delete names[uid];
  await S.be.set("private/" + S.user.uid, { blocked: list, blockedNames: names }, true);
  S.priv = { ...pv, blocked: list, blockedNames: names };
}
export async function blockPerson(uid, name) {
  if (!uid || !S.user || uid === S.user.uid) return false;
  if (!confirm(`Block ${name || "this person"}?\n\n• You won't see each other's chats or messages\n• No new orders between you\n• Any contact details shared between you are hidden\n• You won't see their listings\n\nThey aren't told. You can unblock any time in Profile › Settings.`)) return false;
  try { await setBlocked(uid, name, true); toast("Blocked"); return true; } catch (x) { toast(x.message); return false; }
}

/* ---------------- buying / selling mode ---------------- */
// One account can buy and sell. The switch only changes what the app shows first; it never limits what you can do.
const modeKey = () => "aat.mode." + (S.user ? S.user.uid : "guest");
export function getMode() {
  if (S.user && S.profile && !isSeller()) { S.mode = "buyer"; S.modeFor = modeKey(); return S.mode; }
  if (S.mode && S.modeFor === modeKey()) return S.mode;
  S.modeFor = modeKey();
  try { S.mode = localStorage.getItem(S.modeFor) === "seller" ? "seller" : "buyer"; } catch { S.mode = "buyer"; }
  return S.mode;
}
export function setMode(m) {
  S.mode = m === "seller" ? "seller" : "buyer";
  S.modeFor = modeKey();
  try { localStorage.setItem(S.modeFor, S.mode); } catch {}
  S.activityRole = S.mode === "seller" ? "provider" : "consumer";
}

/* ---------------- seller account on / off ---------------- */
// New members start as buyers. Turning the seller account on (with a short setup) unlocks Selling mode.
// Older accounts that already have listings count as sellers.
export function isSeller() {
  if (!S.user || !S.profile) return false;
  if (S.profile.seller === true) return true;
  if (S.profile.seller === false) return false;
  return S.listings.some((l) => l.providerId === S.user.uid);
}
