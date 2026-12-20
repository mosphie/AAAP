import { openEnquiryForListing } from "./chat.js";
import { badgesHtml } from "./trust.js";
import { holdText } from "./profile.js";
import {
  cfg, S, $, $$, esc, img, money, dtStr, dateStr, initial, go, toast, busy, openModal, closeModal,
  TYPES, CATS, catName, CONDITIONS, priceLabel, quote, rentalUnits, km, distLabel, saveLoc, locate, geocode,
  ratingFor, itemRatingFor, stars, isAvailNow, isAvailToday, availLabel, inStock, parseQuery, scoreListing, localInput, pct, ensureVerified,
  blockPerson, getMode } from "./core.js";

const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" fill="currentColor"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg>';
const TYPE_COLOR = { rent: "#1d4ed8", buy: "#0f766e", service: "#1d4ed8" };
const CAT_COLORS = ["#0f766e", "#1d4ed8", "#7e22ce", "#15803d", "#be185d", "#0f172a", "#a16207", "#0e7490"];
let map = null, mapLayer = null;

const blocked = () => new Set((S.priv && S.priv.blocked) || []);
// Live mode: the database already hides listings of sellers on hold. Demo mode: S.held (see app.js).
// Buying mode shows only other members' items, hires and services (never your own listings).
const active = () => { const b = blocked(), h = S.held || new Set(), me = S.user && getMode() === "buyer" ? S.user.uid : null;
  return S.listings.filter((l) => l.status === "active" && inStock(l) && !b.has(l.providerId) && !h.has(l.providerId) && l.providerId !== me); };
const here = () => S.loc || cfg.defaultLocation;

/* ---------- shared pieces ---------- */
export function card(l) {
  const ph = img(l.photos?.[0]), d = km(S.loc, l), ir = itemRatingFor(l.id), r = ir.count ? ir : ratingFor(l.providerId);
  return `<button class="card" data-id="${esc(l.id)}">
    <div class="thumb">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : `<span class="ph">${initial(l.title)}</span>`}
      <span class="ttag ${esc(l.type)}">${TYPES[l.type]?.short || ""}</span>
      ${isAvailNow(l) ? `<span class="now">Now</span>` : ""}
      <span class="price">${priceLabel(l)}</span></div>
    <div class="body"><span class="title">${esc(l.title)}</span>
      <div class="meta"><span>${esc(l.suburb || "")}</span>${d != null ? `<span class="nowrap">${distLabel(d)}</span>` : ""}${stars(r.avg, r.count)}</div>
      <div class="pills">${l.collection ? `<span class="pill">Collect</span>` : ""}${l.delivery ? `<span class="pill">Delivery ${l.deliveryFee ? money(l.deliveryFee) : "free"}</span>` : ""}${l.type === "service" ? `<span class="pill">Comes to you</span>` : ""}${l.type === "buy" && l.quantity > 1 ? `<span class="pill">${esc(l.quantity)} left</span>` : ""}</div>
    </div></button>`;
}
function bindCards(root) { root.onclick = (e) => { const c = e.target.closest(".card"); if (c) openItem(c.dataset.id); }; }
function locBar() {
  const rs = [0, 1, 2, 5, 10, 20, 50];
  return `<div class="locbar"><button class="locbtn" id="locBtn" type="button">${PIN}<span>${esc(S.loc ? S.loc.label : "Set your location")}</span></button>
    <label class="muted">Distance <select id="radius" class="locbtn" style="padding-right:8px">${rs.map((r) => `<option value="${r}" ${+S.search.radius === r ? "selected" : ""}>${r ? r + " km" : "Any distance"}</option>`).join("")}</select></label></div>`;
}
function bindLocBar(after) {
  $("#locBtn").onclick = () => openLocation(after);
  $("#radius").onchange = (e) => { S.search.radius = +e.target.value; if (S.search.radius && !S.loc) openLocation(after); else after(); };
}
export function openLocation(after) {
  openModal(`<div class="info" style="max-width:520px"><h2>Where are you?</h2>
    <p class="muted" style="margin:0">AAT shows what's nearby. Your exact location is never shown to anyone.</p>
    <button class="btn dark" id="useGps">${PIN} Use my current location</button>
    <form id="locForm" class="field"><label for="locText">Or type a suburb or postcode <span class="muted small">(looked up with OpenStreetMap)</span></label>
      <div style="display:flex;gap:8px"><input id="locText" placeholder="e.g. Newtown NSW or 2042" value="${esc(S.loc && S.loc.label !== "Current location" ? S.loc.label : "")}"><button class="btn" type="submit">Set</button></div></form>
    <div class="err" id="locErr"></div></div>`);
  const done = (loc) => { saveLoc(loc); closeModal(); toast(`Showing results near ${loc.label}`); after && after(); };
  $("#useGps").onclick = async (e) => { busy(e.currentTarget, true, "Finding you…"); try { done(await locate()); } catch (x) { $("#locErr").textContent = x.message; busy(e.currentTarget, false); } };
  $("#locForm").onsubmit = async (e) => { e.preventDefault(); try { done(await geocode($("#locText").value)); } catch (x) { $("#locErr").textContent = x.message; } };
}

/* ---------- home ---------- */
export function renderHome() {
  $("#view").innerHTML = `<section class="hero">
      <span class="kick">ANYTHING. ANYWHERE. ANYTIME.</span>
      <h1>${esc(cfg.tagline || "Whatever you need, find it nearby.").replace(/(nearby\.?)$/i, '<span class="grad">$1</span>')}</h1>
      <p>Buy it, or hire it (tools, gear or someone to do the job), from people near you. Collect it or get it delivered.</p>
      <form class="searchbar" id="homeSearch" role="search"><input id="hq" type="search" placeholder="Try “marshmallows near me” or “drill for tomorrow”" aria-label="Search AAT"><button class="btn primary">Search</button></form>
      ${locBar()}
      <div class="pills" style="margin-top:10px"><button class="btn small" type="button" id="homeMap"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="vertical-align:-3px"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zm0 2.2 6 2v11.6l-6-2V6.2z" fill="currentColor"/></svg> See what's near you on the map</button></div>
    </section>
    <div class="typecards">
      <button class="typecard t-buy" data-type="buy"><b>Buy</b><span>Groceries, essentials and things people no longer need.</span></button>
      <button class="typecard t-rent" data-type="hire"><b>Hire</b><span>Hire tools and gear, or hire someone for a job: mowing, cleaning, moving and more.</span></button>
    </div>
    <div id="homeRails"></div>`;
  $("#homeSearch").onsubmit = (e) => { e.preventDefault(); startSearch({ q: $("#hq").value }); };
  $("#homeMap").onclick = () => startSearch({ view: "map" });
  $$(".typecard").forEach((b) => (b.onclick = () => startSearch({ type: b.dataset.type })));
  bindLocBar(() => renderHome());
  refreshResults(true);
}
export function startSearch(patch) {
  const fresh = { q: "", type: "all", when: "any", cat: "all", min: "", max: "", delivery: false, collection: false, condition: "any", rating: 0 };
  S.search = { ...S.search, ...fresh, ...patch };
  S.logSearch = !!patch.q;
  go("search");
}
function homeRails() {
  const all = active(), loc = S.loc;
  if (!all.length) return `<div class="section"><div class="empty"><h3>No listings yet</h3><p class="muted">${S.user && getMode() === "buyer" ? "Nothing to buy or hire near you yet. Check back soon." : "Be the first in your area: list something to sell or hire out."}</p>${S.user && getMode() === "buyer" ? "" : `<a class="btn primary" href="#list">+ List something</a>`}</div></div>`;
  const near = (l) => !S.search.radius || !loc || (km(loc, l) ?? 0) <= S.search.radius;
  const pool = all.filter(near);
  const nowList = pool.filter(isAvailNow).sort((a, b) => (km(loc, a) ?? 0) - (km(loc, b) ?? 0)).slice(0, 12);
  const nearList = loc ? [...pool].sort((a, b) => (km(loc, a) ?? 1e9) - (km(loc, b) ?? 1e9)).slice(0, 12) : [];
  const recent = [...pool].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 12);
  const rec = pool.map((l) => ({ l, s: scoreListing(l, [], loc) })).filter((x) => x.s).sort((a, b) => b.s.score - a.s.score).slice(0, 12).map((x) => x.l);
  const rail = (title, rows, more) => rows.length ? `<div class="section"><div class="sechead"><h2>${title}</h2>${more || ""}</div><div class="rail">${rows.map(card).join("")}</div></div>` : "";
  return rail("Available now", nowList, `<a href="#search" class="small" data-now>See all</a>`)
    + `<div class="section"><div class="sechead"><h2>Popular categories</h2></div><div class="cats">${CATS.slice(0, 12).map((c, i) =>
      `<button class="cat" data-cat="${c.id}"><i style="background:${CAT_COLORS[i % CAT_COLORS.length]}">${esc(c.name.charAt(0))}</i>${esc(c.name)}</button>`).join("")}</div></div>`
    + (loc ? rail(`Near ${esc(loc.label)}`, nearList) : "")
    + rail("Recently listed", recent)
    + rail("Recommended for you", rec)
    + `<div class="section"><div class="sechead"><h2>Popular searches</h2></div><div class="chips">${(cfg.popularSearches || []).map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join("")}</div></div>`;
}

/* ---------- search ---------- */
export function renderSearch() {
  const f = S.search;
  $("#view").innerHTML = `<section class="page" style="padding-top:18px">
    <form class="searchbar" id="sForm" role="search"><input id="sq" type="search" value="${esc(f.q)}" placeholder="What do you need?" aria-label="Search"><button class="btn primary">Search</button></form>
    <div class="hints" id="hints"></div>
    ${locBar()}
    <div class="chips" id="typeChips">${[["all", "Everything"], ["buy", "Buy"], ["hire", "Hire"]].map(([k, t]) => `<button class="chip" data-t="${k}" aria-pressed="${f.type === k}">${t}</button>`).join("")}
      <button class="chip" id="nowChip" aria-pressed="${f.when === "now"}">Available now</button>
      <button class="chip" id="moreF" aria-expanded="false">More filters</button></div>
    <div class="filters hide" id="filters">
      <label>Availability<select id="fWhen"><option value="any">Any time</option><option value="now">Now / within the hour</option><option value="today">Today or tonight</option></select></label>
      <label>Category<select id="fCat"><option value="all">All categories</option>${CATS.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></label>
      <label>Min price<input id="fMin" inputmode="decimal" placeholder="$"></label>
      <label>Max price<input id="fMax" inputmode="decimal" placeholder="$"></label>
      <label>Condition<select id="fCond"><option value="any">Any</option>${CONDITIONS.map((c) => `<option>${c}</option>`).join("")}</select></label>
      <label>Provider rating<select id="fRate"><option value="0">Any</option><option value="4">4★ and up</option><option value="4.5">4.5★ and up</option></select></label>
      <label class="tick"><input type="checkbox" id="fCol"> Collection</label>
      <label class="tick"><input type="checkbox" id="fDel"> Delivery</label>
    </div>
    <div class="bar"><span id="count" class="muted"></span>
      <span style="display:flex;gap:8px;flex-wrap:wrap"><select id="sort" class="locbtn"><option value="best">Best match</option><option value="near">Nearest</option><option value="price">Lowest price</option><option value="new">Newest</option></select>
      <span class="seg" id="viewSeg"><button data-v="list" aria-pressed="${f.view !== "map"}">List</button><button data-v="map" aria-pressed="${f.view === "map"}">Map</button></span></span></div>
    <div id="results"></div></section>`;
  const set = (id, v) => { const el = $(id); if (el.type === "checkbox") el.checked = !!v; else el.value = v; };
  set("#fWhen", f.when); set("#fCat", f.cat); set("#fMin", f.min); set("#fMax", f.max); set("#fCond", f.condition); set("#fRate", f.rating); set("#fCol", f.collection); set("#fDel", f.delivery); set("#sort", f.sort);
  $("#sForm").onsubmit = (e) => {
    e.preventDefault(); const q = $("#sq").value; const p = parseQuery(q);
    Object.assign(S.search, { q, type: p.type || S.search.type, when: p.when || S.search.when, max: p.max || S.search.max, delivery: p.delivery || S.search.delivery });
    if (p.radius) S.search.radius = p.radius;
    S.logSearch = !!q.trim();
    if (p.nearMe && !S.loc) return openLocation(renderSearch);
    renderSearch();
  };
  $("#typeChips").onclick = (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    if (b.id === "moreF") { const fl = $("#filters"); fl.classList.toggle("hide"); b.setAttribute("aria-expanded", !fl.classList.contains("hide")); return; }
    if (b.id === "nowChip") { S.search.when = S.search.when === "now" ? "any" : "now"; set("#fWhen", S.search.when); }
    else S.search.type = b.dataset.t;
    $$("#typeChips .chip[data-t]").forEach((c) => c.setAttribute("aria-pressed", c.dataset.t === S.search.type));
    $("#nowChip").setAttribute("aria-pressed", S.search.when === "now");
    refreshResults(false);
  };
  $("#filters").onchange = $("#filters").oninput = () => {
    Object.assign(S.search, { when: $("#fWhen").value, cat: $("#fCat").value, min: $("#fMin").value, max: $("#fMax").value, condition: $("#fCond").value, rating: +$("#fRate").value, collection: $("#fCol").checked, delivery: $("#fDel").checked });
    $("#nowChip").setAttribute("aria-pressed", S.search.when === "now"); refreshResults(false);
  };
  $("#sort").onchange = (e) => { S.search.sort = e.target.value; refreshResults(false); };
  $("#viewSeg").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; S.search.view = b.dataset.v; $$("#viewSeg button").forEach((x) => x.setAttribute("aria-pressed", x === b)); refreshResults(false); };
  bindLocBar(renderSearch);
  refreshResults(false);
}

// "Similar items": listings close to what you searched for (same category, similar words, near spellings).
// For buyers, "Hire" covers hiring an item and hiring someone for a job (services).
const typeMatch = (want, have) => !want || want === "all" || want === have || (want === "hire" && (have === "rent" || have === "service"));
function editDist1(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
function similarResults(rows, p) {
  if (!p.words.length && S.search.cat === "all") return [];
  const shown = new Set(rows.map((r) => r.id)), cats = new Set(rows.slice(0, 6).map((r) => r.category));
  if (S.search.cat !== "all") cats.add(S.search.cat);
  for (const w of p.words) for (const c of CATS) if (catName(c.id).toLowerCase().includes(w)) cats.add(c.id);
  const out = [];
  for (const l of active()) {
    if (shown.has(l.id)) continue;
    const titleWords = (l.title + " " + (l.description || "")).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2);
    let s = cats.has(l.category) ? 4 : 0;
    for (const w of p.words) {
      if (w.length < 3) continue;
      if (titleWords.some((t) => t.startsWith(w.slice(0, 4)) || w.startsWith(t.slice(0, 4)))) s += 3;
      else if (w.length >= 4 && titleWords.some((t) => editDist1(t, w))) s += 3;
    }
    if (S.search.type !== "all" && typeMatch(S.search.type, l.type)) s += 1;
    if (s < 3) continue;
    const d = km(S.loc, l);
    if (S.loc && S.search.radius && d != null && d > S.search.radius * 2) continue;
    out.push({ ...l, _score: s + (d != null ? 3 / (1 + d) : 0), _dist: d });
  }
  return out.sort((a, b) => b._score - a._score).slice(0, 8);
}
function recentSearches(add) {
  let list = []; try { list = JSON.parse(localStorage.getItem("aat.recent") || "[]"); } catch {}
  if (add) { list = [add, ...list.filter((x) => x.toLowerCase() !== add.toLowerCase())].slice(0, 6); try { localStorage.setItem("aat.recent", JSON.stringify(list)); } catch {} }
  return list;
}
function results() {
  const f = S.search, p = parseQuery(f.q), loc = S.loc;
  const min = f.min ? Math.round(+f.min * 100) : null, max = f.max ? Math.round(+f.max * 100) : null;
  const rows = [];
  for (const l of active()) {
    if (!typeMatch(f.type, l.type)) continue;
    if (f.when === "now" && !isAvailNow(l)) continue;
    if (f.when === "today" && !isAvailToday(l)) continue;
    if (f.cat !== "all" && l.category !== f.cat) continue;
    if (min != null && l.price < min) continue;
    if (max != null && l.price > max) continue;
    if (f.condition !== "any" && l.condition !== f.condition) continue;
    if (f.collection && !l.collection) continue;
    if (f.delivery && !l.delivery) continue;
    if (f.rating) { const r = ratingFor(l.providerId); if (!r.count || r.avg < f.rating) continue; }
    const s = scoreListing(l, p.words, loc); if (!s) continue;
    if (f.radius && loc && s.dist != null && s.dist > f.radius) continue;
    rows.push({ l, ...s });
  }
  const by = { best: (a, b) => b.score - a.score, near: (a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9), price: (a, b) => a.l.price - b.l.price, new: (a, b) => (b.l.createdAt || 0) - (a.l.createdAt || 0) };
  return rows.sort(by[f.sort] || by.best).map((x) => x.l);
}

export function refreshResults(home) {
  if (home) {
    const box = $("#homeRails"); if (!box) return;
    box.innerHTML = homeRails(); bindCards(box);
    box.querySelectorAll("[data-cat]").forEach((b) => (b.onclick = () => startSearch({ cat: b.dataset.cat })));
    box.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => startSearch({ q: b.dataset.q })));
    const now = box.querySelector("[data-now]"); if (now) now.onclick = (e) => { e.preventDefault(); startSearch({ when: "now" }); };
    return;
  }
  const box = $("#results"); if (!box) return;
  const rows = results(), p = parseQuery(S.search.q);
  $("#hints").innerHTML = p.hints.length ? `<span class="muted" style="background:none;padding:0">Searching for</span>${p.words.length ? `<span>${esc(p.words.join(" "))}</span>` : ""}${p.hints.map((h) => `<span>${esc(h)}</span>`).join("")}` : "";
  $("#count").textContent = `${rows.length} result${rows.length === 1 ? "" : "s"}${S.loc && S.search.radius ? ` within ${S.search.radius} km` : ""}`;
  if (S.logSearch) { S.logSearch = false; S.be.add("searches", { q: S.search.q.slice(0, 120), results: rows.length, type: S.search.type, at: Date.now(), uid: S.user && S.priv?.analytics ? S.user.uid : null }).catch(() => {}); }
  if (S.search.view === "map") return drawMap(box, rows);
  if (map) { map.remove(); map = null; }
  const q = (S.search.q || "").trim(); if (q) recentSearches(q);
  const sim = similarResults(rows, p);
  const relCats = [...new Set([...rows, ...sim].map((l) => l.category))].filter((c) => c !== S.search.cat).slice(0, 5);
  const related = [...relCats.map((c) => `<button class="chip" type="button" data-rcat="${esc(c)}">${esc(catName(c))}</button>`),
    ...recentSearches().filter((x) => x.toLowerCase() !== q.toLowerCase()).slice(0, 4).map((x) => `<button class="chip" type="button" data-rq="${esc(x)}">↺ ${esc(x)}</button>`)];
  const extra = (sim.length ? `<div class="simbox"><h2>${rows.length ? "Similar items you might like" : "Close matches nearby"}</h2><p class="muted small" style="margin:-6px 0 10px">Same kind of thing or similar words to “${esc(q || catName(S.search.cat))}”.</p><div class="grid">${sim.map(card).join("")}</div></div>` : "")
    + (related.length ? `<div class="related"><b class="small">Related searches</b><div class="chips">${related.join("")}</div></div>` : "");
  box.innerHTML = rows.length ? `<div class="grid">${rows.map(card).join("")}</div>${extra}`
    : (sim.length ? `<div class="empty" style="padding:16px"><h3 style="margin:0">No exact matches</h3><p class="muted" style="margin:4px 0 0">Here are similar things instead.</p></div>${extra}` : "") +
    `<div class="empty ${sim.length ? "hide" : ""}"><h3>Nothing nearby matches yet</h3><p class="muted">Try a wider distance or fewer filters. If you have this, you could be the first to list it.</p><div class="pills" style="justify-content:center">
       <button class="btn" id="wider">Search any distance</button><a class="btn primary" href="#list">+ List something</a></div></div>`;
  bindCards(box);
  box.querySelectorAll("[data-rcat]").forEach((b) => (b.onclick = () => startSearch({ q: "", cat: b.dataset.rcat })));
  box.querySelectorAll("[data-rq]").forEach((b) => (b.onclick = () => startSearch({ q: b.dataset.rq })));
  const w = $("#wider"); if (w) w.onclick = () => { S.search.radius = 0; Object.assign(S.search, { when: "any", cat: "all", min: "", max: "", rating: 0, condition: "any" }); renderSearch(); };
}

// The map is opt-in: loading it sends the viewer's IP address to OpenStreetMap and cdnjs.
const mapAllowed = () => { if (!(cfg.privacy || {}).askBeforeMap) return true; try { return localStorage.getItem("aat.mapOk") === "1" || S.mapOkOnce; } catch { return !!S.mapOkOnce; } };
let leafletLoading = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((res, rej) => {
    const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"; css.crossOrigin = "anonymous"; css.referrerPolicy = "no-referrer"; document.head.appendChild(css);
    const js = document.createElement("script"); js.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"; js.crossOrigin = "anonymous"; js.referrerPolicy = "no-referrer";
    js.onload = res; js.onerror = () => { leafletLoading = null; rej(new Error("map failed")); }; document.head.appendChild(js);
  });
  return leafletLoading;
}
// Small map on a listing: a shaded circle around the approximate area, no exact pin.
function drawItemMap(box, l) {
  if (!box) return;
  if (!mapAllowed()) {
    box.innerHTML = `<div class="mapask"><button class="btn small" type="button" id="itemMapYes">Show area on map</button>
      <span class="hint">Loads OpenStreetMap, which sees your IP address like any website. <label class="tick" style="display:inline-flex"><input type="checkbox" id="itemMapRemember"> Remember</label></span></div>`;
    $("#itemMapYes").onclick = () => { S.mapOkOnce = true; if ($("#itemMapRemember").checked) { try { localStorage.setItem("aat.mapOk", "1"); } catch {} } drawItemMap(box, l); };
    return;
  }
  box.innerHTML = `<div class="itemmap" role="img" aria-label="Map of the approximate area around ${esc(l.suburb || "the item")}"><p class="muted small" style="padding:10px">Loading map…</p></div>`;
  loadLeaflet().then(() => {
    const el = box.querySelector(".itemmap"); if (!el || !document.body.contains(el)) return;
    el.innerHTML = "";
    const m = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, dragging: !matchMedia("(pointer:coarse)").matches }).setView([l.lat, l.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 15, referrerPolicy: "strict-origin-when-cross-origin", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' }).addTo(m);
    L.circle([l.lat, l.lng], { radius: 900, color: TYPE_COLOR[l.type] || "#0f766e", weight: 2, fillOpacity: 0.15 }).addTo(m).bindTooltip(l.suburb || "Approximate area");
    if (S.loc) L.circleMarker([S.loc.lat, S.loc.lng], { radius: 7, color: "#fff", weight: 3, fillColor: "#0f172a", fillOpacity: 1 }).addTo(m).bindTooltip("You");
    if (S.loc) { try { m.fitBounds(L.latLngBounds([[l.lat, l.lng], [S.loc.lat, S.loc.lng]]).pad(0.25), { maxZoom: 14 }); } catch {} }
    setTimeout(() => m.invalidateSize(), 150);
  }).catch(() => { box.innerHTML = `<p class="muted small">The map couldn't load. Check your internet connection.</p>`; });
}
function drawMap(box, rows) {
  if (!mapAllowed()) {
    box.innerHTML = `<div class="empty"><h3>Show the map?</h3><p class="muted">The map is drawn by OpenStreetMap. Loading it shares your IP address with OpenStreetMap and the cdnjs code service, the way any website does. AAT doesn't send them anything else.</p>
      <label class="tick" style="justify-content:center;margin:8px 0"><input type="checkbox" id="mapRemember"> Remember my choice on this device</label>
      <div class="pills" style="justify-content:center"><button class="btn primary" id="mapYes">Show map</button><button class="btn" id="mapNo">Use list instead</button></div></div>`;
    $("#mapYes").onclick = () => { S.mapOkOnce = true; if ($("#mapRemember").checked) { try { localStorage.setItem("aat.mapOk", "1"); } catch {} } refreshResults(false); };
    $("#mapNo").onclick = () => { S.search.view = "list"; renderSearch(); };
    return;
  }
  if (!window.L) {
    box.innerHTML = `<p class="muted">Loading map…</p>`;
    loadLeaflet().then(() => S.search.view === "map" && refreshResults(false)).catch(() => { box.innerHTML = `<div class="empty"><h3>The map couldn't load</h3><p class="muted">Check your internet connection, or use List view.</p></div>`; });
    return;
  }
  S.mapTries = 0;
  if (!map || !box.querySelector("#map")) {
    box.innerHTML = `<div id="map" role="application" aria-label="Map of listings"></div><p class="hint">Pins show approximate areas, never exact addresses.</p>`;
    const c = here();
    map = L.map("map").setView([c.lat, c.lng], S.search.radius ? Math.max(9, 15 - Math.log2(S.search.radius * 2)) : 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, referrerPolicy: "strict-origin-when-cross-origin", attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors' }).addTo(map);
  }
  if (mapLayer) mapLayer.remove();
  mapLayer = L.layerGroup().addTo(map);
  if (S.loc) L.circleMarker([S.loc.lat, S.loc.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#0f172a", fillOpacity: 1 }).addTo(mapLayer).bindTooltip("You");
  if (S.loc && S.search.radius) L.circle([S.loc.lat, S.loc.lng], { radius: S.search.radius * 1000, color: "#0f766e", weight: 1, fillOpacity: 0.05 }).addTo(mapLayer);
  for (const l of rows) {
    if (l.lat == null) continue;
    const m = L.circleMarker([l.lat, l.lng], { radius: 10, color: "#fff", weight: 2, fillColor: TYPE_COLOR[l.type] || "#0f172a", fillOpacity: 0.95 }).addTo(mapLayer);
    const el = document.createElement("div");
    const t = document.createElement("b"); t.textContent = l.title; el.append(t, document.createElement("br"));
    const pr = document.createElement("span"); pr.innerHTML = priceLabel(l); el.append(pr, document.createElement("br"));
    const b = document.createElement("button"); b.className = "btn small"; b.textContent = "View"; b.style.marginTop = "6px"; b.onclick = () => openItem(l.id); el.append(b);
    m.bindPopup(el);
  }
  setTimeout(() => map && map.invalidateSize(), 50);
}

/* ---------- item detail + checkout ---------- */
export async function openItem(id) {
  const l = S.listings.find((x) => x.id === id);
  if (!l) { if (S.listings.length) toast("That listing is no longer available."); return; }
  const mine = S.user && l.providerId === S.user.uid;
  const photos = (l.photos || []).map(img).filter(Boolean);
  const d = km(S.loc, l), r = ratingFor(l.providerId), ir = itemRatingFor(l.id);
  let prov = null; try { prov = await S.be.get("profiles/" + l.providerId); } catch {}
  const revs = S.reviews.filter((x) => x.revieweeId === l.providerId && x.role !== "provider").sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const facts = [];
  if (l.original) facts.push(["Genuine?", `The seller says this is an original, genuine item${l.originalNote ? `: ${esc(l.originalNote)}` : "."}<br><span class="muted small">Not checked by AAT. Ask to see the receipt or serial number before you pay, and report fakes.</span>`]);
  facts.push(["Rating", ir.count ? stars(ir.avg, ir.count) : `<span class="muted">No ratings yet</span>`]);
  if (l.condition && l.type !== "service") facts.push(["Condition", esc(l.condition)]);
  if (l.type === "buy") { facts.push(["In stock", `${esc(l.quantity)}${l.unit ? " × " + esc(l.unit) : ""}`]); }
  if (l.consumable) {
    if (l.bestBefore) facts.push(["Best before", esc(dateStr(new Date(l.bestBefore + "T00:00").getTime()))]);
    facts.push(["Packaging", l.sealed ? "Unopened / sealed" : "Opened"]);
    if (l.allergens) facts.push(["Allergens", esc(l.allergens)]);
    if (l.storage) facts.push(["Storage", esc(l.storage)]);
  }
  if (l.type === "rent" && l.deposit) facts.push(["Deposit", `${money(l.deposit)} refundable`]);
  if (l.type === "service" && l.serviceRadiusKm) facts.push(["Travels up to", `${esc(l.serviceRadiusKm)} km`]);
  if (l.collection) facts.push(["Collection", `From ${esc(l.suburb)}${l.collectionNotes ? " · " + esc(l.collectionNotes) : ""}. Exact address shared after the provider accepts.`]);
  if (l.delivery) facts.push(["Delivery", `${l.deliveryFee ? money(l.deliveryFee) : "Free"}${l.deliveryRadiusKm ? ` · up to ${esc(l.deliveryRadiusKm)} km` : ""}${l.deliveryMin ? ` · min order ${money(l.deliveryMin)}` : ""}`]);
  const upcoming = (l.booked || []).filter((b) => b.end > Date.now()).sort((a, b) => a.start - b.start);
  if (l.type === "rent") facts.push(["Booked", upcoming.length ? upcoming.slice(0, 4).map((b) => `${esc(dtStr(b.start))} – ${esc(dtStr(b.end))}`).join("<br>") : "No upcoming bookings"]);

  openModal(`<div class="detail">
    <div class="gallery protect">${photos.length ? photos.map((p) => `<div><img src="${esc(p)}" alt="" draggable="false"></div>`).join("") : `<div><span class="ph" style="font-size:96px;font-weight:800;color:var(--line)">${initial(l.title)}</span></div>`}</div>
    <div class="info">
      <div class="pills"><span class="ttag ${esc(l.type)}" style="position:static">${TYPES[l.type]?.label}</span><span class="pill">${esc(catName(l.category))}</span></div>
      <div><h2 style="margin-bottom:4px">${esc(l.title)}</h2><div class="bigprice">${priceLabel(l)}</div></div>
      <div class="meta"><span>${isAvailNow(l) ? `<span class="now" style="position:static;display:inline-flex">Now</span> ` : ""}${esc(availLabel(l))}</span><span>${esc(l.suburb)} ${esc(l.postcode || "")}</span>${d != null ? `<span>${distLabel(d)} away</span>` : ""}</div>
      ${l.description ? `<p style="margin:0;white-space:pre-wrap">${esc(l.description)}</p>` : ""}
      <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      ${l.lat != null ? `<div><b class="small">Where it is</b> <span class="muted small">(approximate area, never the exact address)</span><div id="itemMap"></div></div>` : ""}
      <div class="who"><span class="avatar">${initial(prov?.name || l.providerName)}</span><div><b>${esc(prov?.name || l.providerName || "Provider")}</b><div class="small"><span class="muted">Seller</span> ${stars(r.avg, r.count)} ${prov?.suburb ? `<span class="muted">· ${esc(prov.suburb)}</span>` : ""}</div>${!prov && !mine ? `<div class="small muted">This member keeps their profile private. Their ratings are still shown.</div>` : ""}${badgesHtml(prov, { sales: S.reviews.filter((x) => x.revieweeId === l.providerId && x.role === "consumer").length })}</div></div>
      <p class="small muted" style="margin:0">AAT is the meeting place only: the deal, returns and refunds are between you and the ${l.type === "service" ? "provider" : "seller"}. Check their badges and reviews, pay through AAT, and keep messages in AAT.</p>
      ${revs.length ? `<div class="small">${revs.map((x) => `<p style="margin:4px 0"><span class="badge ok" style="font-size:11px;padding:1px 7px">✓ Verified purchase</span> <span class="stars" aria-label="Seller ${x.rating} of 5">${"★".repeat(x.rating)}${"☆".repeat(5 - x.rating)}</span>${x.itemRating ? ` <span class="muted small">item ${x.itemRating}/5</span>` : ""} ${esc(x.text || "")}</p>`).join("")}</div>` : ""}
      <div id="askRow"></div>
      <div id="act"></div>
      ${!mine ? `<div class="pills"><button class="btn ghost small" id="report" type="button">Report this listing</button>${S.user ? `<button class="btn ghost small" id="block" type="button">Block this person</button>` : ""}</div>` : ""}
    </div></div>`);
  $$(".protect img").forEach((im) => { im.oncontextmenu = (e) => e.preventDefault(); });
  drawItemMap($("#itemMap"), l);
  const rep = $("#report"); if (rep) rep.onclick = () => reportForm(l);
  const blk = $("#block"); if (blk) blk.onclick = async () => {
    if (await blockPerson(l.providerId, l.providerName)) { closeModal(); refreshResults(location.hash.startsWith("#search") ? false : true); }
  };
  const act = $("#act");
  if (mine) {
    act.innerHTML = `<p class="muted" style="margin:0">This is your listing.</p><div class="pills"><button class="btn" id="edit">Edit listing</button><button class="btn" id="toggle">${l.online === false ? "Mark available" : "Mark unavailable"}</button></div>`;
    $("#edit").onclick = () => { closeModal(); S.editingId = l.id; go("list"); };
    $("#toggle").onclick = async () => { await S.be.update("listings/" + l.id, { online: l.online === false, updatedAt: Date.now() }); closeModal(); toast("Availability updated"); };
    return;
  }
  if (!S.user) { act.innerHTML = `<div class="pills"><a class="btn primary" href="#login">Log in to ${l.type === "buy" ? "buy" : "book"}</a><a class="btn" href="#join">Join free</a></div>`; S.after = "item-" + l.id; act.onclick = () => closeModal(); return; }
  if (S.suspended) { act.innerHTML = `<p class="err">${esc(holdText())}</p>`; return; }
  if (!inStock(l)) { act.innerHTML = `<p class="st cancelled">Sold out</p>`; return; }
  if (blocked().has(l.providerId)) { act.innerHTML = `<p class="muted">You've blocked this person. Unblock them in Profile › Settings to order.</p>`; return; }
  const ask = $("#askRow");
  if (ask) { ask.innerHTML = `<button class="btn" id="askBtn" type="button">💬 Ask the ${l.type === "service" ? "provider" : "seller"} before ordering</button>`; $("#askBtn").onclick = () => openEnquiryForListing(l); }
  checkoutForm(l, act, d);
}

function checkoutForm(l, act, dist) {
  const methods = l.type === "service" ? [["onsite", "At your place", `The provider comes to you${l.serviceRadiusKm ? ` (within ${l.serviceRadiusKm} km)` : ""}.`]]
    : [l.collection && ["collection", "Collect", `Pick up from ${esc(l.suburb)}. You'll get the address once accepted.`],
       l.delivery && ["delivery", "Delivery", `${l.deliveryFee ? money(l.deliveryFee) : "Free"} · provider delivers to you.`]].filter(Boolean);
  const now = Date.now(), startDef = Math.ceil((now + 3600e3) / 1800e3) * 1800e3;
  const span = { hour: 2 * 3600e3, day: 24 * 3600e3, week: 7 * 24 * 3600e3 }[l.rateUnit] || 24 * 3600e3;
  const addrs = S.priv?.addresses || [];
  act.innerHTML = `<form id="co" class="form" style="gap:12px">
    ${l.online === false ? `<p class="st requested" style="white-space:normal">The provider has marked this as not available right now. You can still send a request.</p>` : ""}
    ${l.type === "buy" ? `<div class="field"><label for="qty">Quantity${l.unit ? ` (${esc(l.unit)})` : ""}</label><input id="qty" type="number" min="1" max="${esc(l.quantity)}" value="1" inputmode="numeric"></div>` : ""}
    ${l.type === "rent" ? `<div class="row2"><div class="field"><label for="from">From</label><input id="from" type="datetime-local" value="${localInput(startDef)}"></div><div class="field"><label for="to">Return by</label><input id="to" type="datetime-local" value="${localInput(startDef + span)}"></div></div>` : ""}
    ${l.type === "service" ? `<div class="row2"><div class="field"><label for="when">Preferred time</label><input id="when" type="datetime-local" value="${localInput(startDef + 24 * 3600e3)}"></div>
      ${l.rateUnit === "hour" ? `<div class="field"><label for="hrs">Hours needed</label><input id="hrs" type="number" min="1" max="24" value="2"></div>` : ""}</div>
      <div class="field"><label for="details">What do you need done?</label><textarea id="details" required placeholder="Size of the job, access, anything to know"></textarea></div>` : ""}
    <span class="lbl">${l.type === "service" ? "Where" : "How do you want it?"}</span>
    ${methods.map(([v, t, s], i) => `<label class="opt"><input type="radio" name="m" value="${v}" ${i ? "" : "checked"}><span><b>${t}</b><br><span class="muted small">${s}</span></span></label>`).join("")}
    <div class="field hide" id="addrF"><label for="addr">${l.type === "service" ? "Address for the job" : "Delivery address"}</label>
      ${addrs.length ? `<select id="addrSel"><option value="">Choose a saved address…</option>${addrs.map((a) => `<option>${esc(a)}</option>`).join("")}</select>` : ""}
      <textarea id="addr" rows="2" placeholder="Street, suburb, postcode"></textarea><span class="hint">Only shared with this provider.</span></div>
    <div class="field"><label for="phone">Your phone (shared once the provider accepts)</label><input id="phone" type="tel" value="${esc(S.priv?.phone || "")}"></div>
    <div class="field"><label for="note">Message to provider (optional)</label><input id="note" maxlength="300"></div>
    <div class="sum" id="sum"></div>
    <div class="err" id="coErr"></div>
    <button class="btn primary" type="submit">${TYPES[l.type].verb}</button>
    <span class="hint">The provider confirms availability before anything is charged. Test version: payments are simulated.</span></form>`;
  const f = $("#co");
  const method = () => f.querySelector("input[name=m]:checked")?.value || methods[0]?.[0];
  const units = () => {
    if (l.type === "buy") return Math.max(1, Math.min(l.quantity || 1, parseInt($("#qty").value) || 1));
    if (l.type === "rent") return rentalUnits(l, new Date($("#from").value).getTime(), new Date($("#to").value).getTime());
    return l.rateUnit === "hour" ? Math.max(1, parseInt($("#hrs").value) || 1) : 1;
  };
  const unitWord = () => (l.type === "buy" ? l.unit || "item" : l.rateUnit || "job");
  const upd = () => {
    const m = method();
    $("#addrF").classList.toggle("hide", !(m === "delivery" || m === "onsite"));
    const u = units(), q = quote(l, u, m);
    $("#sum").innerHTML = u ? `<div><span>${u} × ${esc(unitWord())} @ ${money(l.price)}</span><span>${money(q.subtotal)}</span></div>
      ${q.deliveryFee ? `<div><span>Delivery</span><span>${money(q.deliveryFee)}</span></div>` : ""}
      ${q.serviceFee ? `<div><span>AAT service fee (${pct(cfg.serviceFeeRate)})</span><span>${money(q.serviceFee)}</span></div>` : `<div class="small muted"><span>No AAT fee for buyers</span><span>$0.00</span></div>`}
      <div class="total"><span>You pay</span><span>${money(q.total)}</span></div>
      ${l.type === "rent" && l.deposit ? `<div class="small muted"><span>Plus refundable deposit held at handover</span><span>${money(l.deposit)}</span></div>` : ""}`
      : `<div><span class="err">Choose a return time after the start time.</span></div>`;
  };
  f.oninput = f.onchange = upd; upd();
  const sel = $("#addrSel"); if (sel) sel.onchange = () => { if (sel.value) $("#addr").value = sel.value; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#coErr"), btn = f.querySelector("[type=submit]"), m = method(), u = units(), q = quote(l, u, m);
    const address = $("#addr").value.trim(), phone = $("#phone").value.trim();
    if (!u) return (err.textContent = "Check the dates: the return time must be after the start time.");
    if ((m === "delivery" || m === "onsite") && address.length < 6) return (err.textContent = "Please add the address.");
    if (phone.replace(/\D/g, "").length < 8) return (err.textContent = "Please add a phone number so the provider can reach you.");
    if (m === "delivery" && l.deliveryMin && q.subtotal < l.deliveryMin) return (err.textContent = `Delivery needs a minimum order of ${money(l.deliveryMin)}. Add more or choose collection.`);
    if (m === "delivery" && l.deliveryRadiusKm && dist != null && dist > l.deliveryRadiusKm) return (err.textContent = `You're about ${distLabel(dist)} away, outside this provider's ${l.deliveryRadiusKm} km delivery area.`);
    let start = null, end = null, when = null;
    if (l.type === "rent") {
      start = new Date($("#from").value).getTime(); end = new Date($("#to").value).getTime();
      if (start < Date.now() - 600e3) return (err.textContent = "The start time is in the past.");
      if ((l.booked || []).some((b) => start < b.end && end > b.start)) return (err.textContent = "Those dates overlap an existing booking. Pick different times.");
    }
    if (l.type === "service") {
      when = new Date($("#when").value).getTime();
      if (!$("#details").value.trim()) return (err.textContent = "Tell the provider what you need done.");
    }
    if (!(await ensureVerified(err))) return;
    busy(btn, true, "Sending…");
    const at = Date.now();
    const order = {
      type: l.type, listingId: l.id, listingTitle: l.title, category: l.category, providerId: l.providerId, providerName: l.providerName,
      providerSuburb: l.suburb || "", consumerId: S.user.uid, consumerName: S.profile.name, consumerPhone: phone, providerPhone: "",
      method: m, address: m === "collection" ? "" : address, note: $("#note").value.trim(), details: l.type === "service" ? $("#details").value.trim() : "",
      units: u, unitWord: unitWord(), price: l.price, start, end, when, deposit: l.type === "rent" ? l.deposit || 0 : 0,
      ...q, status: "requested", createdAt: at, updatedAt: at,
      history: [{ at, by: "consumer", text: "Request sent" }],
    };
    try {
      const path = S.be.newId("orders");
      await S.be.transact(async (t) => {
        const fresh = await t.get("listings/" + l.id);
        if (!fresh || fresh.status !== "active") throw new Error("Sorry, this listing was just removed.");
        if (l.type === "buy" && (fresh.quantity || 0) < u) throw new Error(`Only ${fresh.quantity || 0} left. Lower the quantity.`);
        if (l.type === "rent" && (fresh.booked || []).some((b) => start < b.end && end > b.start)) throw new Error("Someone just booked those dates. Pick different times.");
        t.set(path, order);
      });
      if (phone !== S.priv?.phone) { S.priv = { ...(S.priv || {}), phone }; S.be.set("private/" + S.user.uid, { phone }, true).catch(() => {}); }
      closeModal(); toast("Request sent. You'll see it in Activity when the provider responds.");
      S.activityRole = "consumer"; go("activity");
    } catch (x) { err.textContent = x.message; busy(btn, false); }
  };
}

/* ---------- report a listing (stolen photos, scams, prohibited items) ---------- */
const REPORT_REASONS = ["Stolen or copied photos", "Scam or fake listing", "Fake, counterfeit or replica item", "Prohibited item", "Unsafe or expired food", "Offensive content", "Wrong category or misleading", "Other"];
function reportForm(l) {
  const act = $("#act");
  if (!S.user) { act.innerHTML = `<p class="small">Please <a href="#login">log in</a> to report a listing. Copyright owners without an account can email ${esc((cfg.legal || {}).copyrightEmail || "AAT")}.</p>`; S.after = "item-" + l.id; return; }
  act.innerHTML = `<form class="form" id="rpf" style="gap:10px"><b>Report this listing</b>
    <div class="field"><label for="rpR">What's wrong?</label><select id="rpR">${REPORT_REASONS.map((r) => `<option>${r}</option>`).join("")}</select></div>
    <div class="field"><label for="rpD">Details</label><textarea id="rpD" maxlength="1000" placeholder="For copied photos, say where the original is (for example a link)."></textarea></div>
    <div class="err" id="rpE"></div><div class="pills"><button class="btn primary" type="submit">Send report</button><button class="btn ghost" type="button" id="rpX">Cancel</button></div>
    <span class="hint">Reports are private. The person who listed it isn't told who reported it.</span></form>`;
  $("#rpX").onclick = () => openItem(l.id);
  $("#rpf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"); busy(b, true, "Sending…");
    try {
      await S.be.add("reports", { listingId: l.id, listingTitle: l.title, providerId: l.providerId, reporterId: S.user.uid, reason: $("#rpR").value, details: $("#rpD").value.trim(), status: "open", at: Date.now() });
      act.innerHTML = `<p class="st completed" style="white-space:normal">Thanks. AAT will review this listing.</p>`;
    } catch (x) { $("#rpE").textContent = x.message; busy(b, false); }
  };
}
