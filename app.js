import { createLocalBackend, createFirebaseBackend } from "./backend.js";

const cfg = window.AAAP_CONFIG || {};
const RATE = Number(cfg.commissionRate ?? 0.1);
const CATS = ["Furniture", "Electronics", "Clothing & shoes", "Home & garden", "Baby & kids", "Sports & outdoors",
  "Tools", "Books & music", "Vehicles & parts", "Services", "Other"];
const CONDS = ["New", "Like new", "Good", "Fair", "For parts"];

const S = { be: null, user: null, profile: null, priv: null, listings: [], orders: [], allOrders: [],
  q: "", cat: "All", deliveryOnly: false, tab: "profile", editingId: null, draft: [], unsubOrders: null, unsubAll: null };

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const img = (src) => (typeof src === "string" && src.startsWith("data:image/") ? src : "");
const money = (cents) => new Intl.NumberFormat(cfg.locale || "en-AU", { style: "currency", currency: cfg.currency || "AUD" }).format((cents || 0) / 100);
const toCents = (v) => Math.round(parseFloat(String(v).replace(/[^0-9.]/g, "")) * 100) || 0;
const date = (ms) => (ms ? new Date(ms).toLocaleDateString(cfg.locale || "en-AU", { day: "numeric", month: "short", year: "numeric" }) : "");
const initial = (n) => esc((n || "?").trim().charAt(0).toUpperCase());
const commissionOn = (price) => Math.round(price * RATE);
const isAdmin = () => !!S.user && (S.be.mode === "demo" || (cfg.adminEmails || []).map((e) => e.toLowerCase()).includes(S.user.email));
const go = (h) => { if (location.hash === "#" + h) route(); else location.hash = h; };
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.remove("hide"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hide"), 3200); }
function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.l = btn.textContent; btn.textContent = label || "Saving…"; btn.disabled = true; } else { btn.textContent = btn.dataset.l || btn.textContent; btn.disabled = false; } }
const pct = Math.round(RATE * 1000) / 10;

/* ---------- start ---------- */
(async function start() {
  $("#brandName").textContent = cfg.appName || "AAAP";
  $("#brandTag").textContent = (cfg.appName || "A").charAt(0);
  document.title = `${cfg.appName || "AAAP"} — ${cfg.tagline || "post anything"}`;
  $("#foot").textContent = `${cfg.appName || "AAAP"} · Payments are in test mode: no real money moves yet. The app keeps a ${pct}% commission on each sale.`;
  try {
    S.be = cfg.firebase ? await createFirebaseBackend(cfg.firebase) : createLocalBackend();
  } catch (e) {
    console.error(e);
    S.be = createLocalBackend();
    toast("Couldn't connect to Firebase, so the app is running in demo mode. Check config.js.");
  }
  if (S.be.mode === "demo") {
    $("#modeBanner").classList.remove("hide");
    $("#modeText").innerHTML = "<b>Demo mode.</b> Accounts and listings are saved only in this browser. Follow README Part 2 to share them with everyone.";
  }
  S.be.listenListings((rows) => { S.listings = rows; refresh("listings"); }, (e) => toast(e.message));
  S.be.onAuth(async (u) => {
    if (u && S.user && u.uid === S.user.uid) return; // same person, nothing changed
    S.user = u; S.profile = null; S.priv = null;
    if (S.unsubOrders) { S.unsubOrders(); S.unsubOrders = null; }
    if (S.unsubAll) { S.unsubAll(); S.unsubAll = null; }
    S.orders = []; S.allOrders = [];
    if (u) {
      try {
        const [p, pv] = await Promise.all([S.be.getProfile(u.uid), S.be.getPrivate(u.uid)]);
        S.profile = S.profile || p; S.priv = S.priv || pv; // the join form may have saved these meanwhile
      } catch (e) { toast(e.message); }
      S.unsubOrders = S.be.listenMyOrders(u.uid, (rows) => { S.orders = rows; refresh("orders"); }, (e) => toast(e.message));
      if (isAdmin()) S.unsubAll = S.be.listenAllOrders((rows) => { S.allOrders = rows; refresh("all"); }, (e) => toast(e.message));
      if (S.joining) return renderNav(); // the join form finishes and navigates by itself
    }
    route();
  });
  window.addEventListener("hashchange", route);
  $("#modalClose").onclick = closeModal;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
})();

/* ---------- routing ---------- */
function current() { return (location.hash || "#browse").slice(1) || "browse"; }
function route() {
  renderNav();
  let r = current();
  const needsUser = ["sell", "account", "admin"];
  if (needsUser.includes(r) && !S.user) { S.after = r; return renderLogin(); }
  if (S.user && !S.profile && r !== "join") { S.tab = "profile"; return renderAccount(true); }
  if (r === "admin" && !isAdmin()) r = "browse";
  ({ browse: renderBrowse, sell: renderSell, account: () => renderAccount(), admin: renderAdmin, login: renderLogin, join: renderJoin }[r] || renderBrowse)();
  window.scrollTo(0, 0);
}
function refresh(what) {
  const r = current();
  if (r === "browse" || r === "") renderGrid();
  if (r === "account" && S.user && S.profile) renderTab();
  if (r === "admin" && (what === "all" || what === "listings")) renderAdmin();
}
function renderNav() {
  const r = current();
  const a = (h, t, cls = "btn ghost") => `<a class="${cls}" href="#${h}" ${r === h ? 'aria-current="page"' : ""}>${t}</a>`;
  $("#nav").innerHTML = S.user
    ? a("browse", "Browse") + a("account", "My account") + (isAdmin() ? a("admin", "Earnings") : "") +
      a("sell", "+ Post an item", "btn primary")
    : a("browse", "Browse") + a("login", "Log in", "btn") + a("join", "Join free", "btn primary");
}
async function logout() { await S.be.logout(); toast("Logged out"); go("browse"); }

/* ---------- browse ---------- */
function renderBrowse() {
  $("#view").innerHTML = `
    <section class="hero">
      <h1>${esc(cfg.tagline || "Post anything. Pick it up or get it delivered.")}</h1>
      <p>Buy and sell with people nearby. Choose pickup or delivery at checkout.</p>
    </section>
    <div class="filters">
      <input class="search" id="q" type="search" placeholder="Search items or suburbs" value="${esc(S.q)}" aria-label="Search">
      <label class="toggle"><input type="checkbox" id="dOnly" ${S.deliveryOnly ? "checked" : ""}> Delivery available</label>
    </div>
    <div class="chips" id="chips">${["All", "Free", ...CATS].map((c) => `<button class="chip" data-c="${esc(c)}" aria-pressed="${S.cat === c}">${esc(c)}</button>`).join("")}</div>
    <div class="grid" id="grid"></div>`;
  $("#q").oninput = (e) => { S.q = e.target.value; renderGrid(); };
  $("#dOnly").onchange = (e) => { S.deliveryOnly = e.target.checked; renderGrid(); };
  $("#chips").onclick = (e) => {
    const b = e.target.closest(".chip"); if (!b) return;
    S.cat = b.dataset.c; document.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); renderGrid();
  };
  renderGrid();
}
function visibleListings() {
  const q = S.q.trim().toLowerCase();
  return S.listings
    .filter((l) => l.status !== "sold")
    .filter((l) => S.cat === "All" || (S.cat === "Free" ? !l.price : l.category === S.cat))
    .filter((l) => !S.deliveryOnly || l.delivery)
    .filter((l) => !q || [l.title, l.description, l.suburb, l.category].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}
function card(l) {
  const ph = img(l.photos?.[0]);
  return `<button class="card" data-id="${esc(l.id)}">
    <div class="thumb">${ph ? `<img src="${esc(ph)}" alt="" loading="lazy">` : `<span class="ph">${initial(l.title)}</span>`}
      <span class="price">${l.price ? money(l.price) : "Free"}</span>
      ${l.status === "reserved" ? `<span class="status">Reserved</span>` : ""}</div>
    <div class="body"><span class="title">${esc(l.title)}</span>
      <span class="muted small">${esc(l.suburb || "")}${l.condition ? " · " + esc(l.condition) : ""}</span>
      <div class="badges">${l.pickup ? `<span class="badge">Pickup</span>` : ""}${l.delivery ? `<span class="badge">Delivery ${l.deliveryFee ? money(l.deliveryFee) : "free"}</span>` : ""}</div>
    </div></button>`;
}
function renderGrid() {
  const g = $("#grid"); if (!g) return;
  const rows = visibleListings(), active = S.listings.some((l) => l.status !== "sold");
  g.innerHTML = rows.length ? rows.map(card).join("") : `<div class="empty">
      <h3>${active ? "Nothing matches that search" : "No items for sale right now"}</h3>
      <p class="muted">${active ? "Try another word or category." : "Be the first: post something you no longer need."}</p>
      <a class="btn primary" href="#sell">+ Post an item</a></div>`;
  g.onclick = (e) => { const c = e.target.closest(".card"); if (c) openItem(c.dataset.id); };
}

/* ---------- item detail + checkout ---------- */
async function openItem(id) {
  const l = S.listings.find((x) => x.id === id); if (!l) return;
  const mine = S.user && l.sellerId === S.user.uid;
  const photos = (l.photos || []).map(img).filter(Boolean);
  let seller = null; try { seller = await S.be.getProfile(l.sellerId); } catch {}
  const methods = [l.pickup && "pickup", l.delivery && "delivery"].filter(Boolean);
  $("#modalBody").innerHTML = `<div class="detail">
    <div class="gallery">${photos.length ? photos.map((p) => `<div><img src="${esc(p)}" alt=""></div>`).join("") : `<div><span class="ph" style="font-size:96px;font-weight:700;color:var(--line)">${initial(l.title)}</span></div>`}</div>
    <div class="info">
      <div><h2>${esc(l.title)}</h2><div class="bigprice">${l.price ? money(l.price) : "Free"}</div></div>
      <div class="badges"><span class="badge">${esc(l.category || "Other")}</span>${l.condition ? `<span class="badge">${esc(l.condition)}</span>` : ""}<span class="badge">${esc(l.suburb || "")} ${esc(l.postcode || "")}</span></div>
      ${l.description ? `<p style="margin:0;white-space:pre-wrap">${esc(l.description)}</p>` : ""}
      <div class="seller"><span class="avatar">${initial(seller?.name || l.sellerName)}</span><div><b>${esc(seller?.name || l.sellerName || "Seller")}</b><div class="muted small">${esc(seller?.suburb || "")}${seller?.createdAt ? " · member since " + date(seller.createdAt) : ""}</div></div></div>
      <div id="buy"></div>
    </div></div>`;
  openModal();
  const buy = $("#buy");
  if (mine) {
    buy.innerHTML = `<p class="muted">This is your listing.</p><div class="badges"><button class="btn" id="edit">Edit listing</button></div>`;
    $("#edit").onclick = () => { closeModal(); S.editingId = l.id; go("sell"); };
    return;
  }
  if (l.status !== "available") { buy.innerHTML = `<p class="pill pending" style="display:inline-block">Reserved by another buyer</p>`; return; }
  if (!S.user) { buy.innerHTML = `<a class="btn primary" href="#login" id="lg">Log in to buy</a> <a class="btn" href="#join">Create an account</a>`; buy.onclick = closeModal; S.after = "browse"; return; }
  buy.innerHTML = `<form id="orderForm" class="form" style="gap:12px">
    <span class="lbl">How do you want it?</span>
    ${methods.map((m, i) => `<label class="opt"><input type="radio" name="method" value="${m}" ${i === 0 ? "checked" : ""}>
      <span><b>${m === "pickup" ? "Pick up" : "Delivery"}</b><br><span class="muted small">${m === "pickup" ? `Collect from the seller in ${esc(l.suburb || "their suburb")}. You'll arrange a time by phone.` : `The seller delivers to you · ${l.deliveryFee ? money(l.deliveryFee) : "free"}`}</span></span></label>`).join("")}
    <div class="field hide" id="addrF"><label for="addr">Delivery address</label><textarea id="addr" rows="2" placeholder="Street, suburb, postcode">${esc(S.profile?.address || "")}</textarea></div>
    <div class="field"><label for="phone">Your phone (shared with the seller once they accept)</label><input id="phone" type="tel" required value="${esc(S.priv?.phone || "")}"></div>
    <div class="field"><label for="note">Message to seller (optional)</label><input id="note" maxlength="300"></div>
    <div class="sum" id="sum"></div>
    <div class="err" id="oErr"></div>
    <button class="btn primary" type="submit">Place order (test payment)</button>
    <span class="hint">No real money is charged in this version.</span></form>`;
  const f = $("#orderForm");
  const method = () => f.querySelector("input[name=method]:checked")?.value || "pickup";
  const fee = () => (method() === "delivery" ? l.deliveryFee || 0 : 0);
  const upd = () => {
    $("#addrF").classList.toggle("hide", method() !== "delivery");
    $("#sum").innerHTML = `<div><span>Item</span><span>${money(l.price)}</span></div>
      ${method() === "delivery" ? `<div><span>Delivery</span><span>${money(fee())}</span></div>` : ""}
      <div class="total"><span>You pay</span><span>${money((l.price || 0) + fee())}</span></div>`;
  };
  f.onchange = upd; upd();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = f.querySelector("button[type=submit]"), m = method(), address = $("#addr").value.trim(), phone = $("#phone").value.trim();
    if (m === "delivery" && address.length < 6) return ($("#oErr").textContent = "Please enter a delivery address.");
    if (phone.length < 6) return ($("#oErr").textContent = "Please enter a phone number so the seller can reach you.");
    busy(btn, true, "Placing order…");
    const price = l.price || 0, deliveryFee = fee(), commission = commissionOn(price);
    try {
      await S.be.placeOrder({
        listingId: l.id, listingTitle: l.title, sellerId: l.sellerId, sellerName: seller?.name || l.sellerName || "",
        sellerSuburb: l.suburb || "", buyerId: S.user.uid, buyerName: S.profile.name, buyerPhone: phone, sellerPhone: "",
        method: m, address: m === "delivery" ? address : "", note: $("#note").value.trim(),
        price, deliveryFee, commission, total: price + deliveryFee, sellerPayout: price - commission + deliveryFee,
        status: "pending", createdAt: Date.now(), updatedAt: Date.now(),
      }, l.id);
      if (phone !== S.priv?.phone) { S.priv = { ...(S.priv || {}), phone }; S.be.savePrivate(S.user.uid, S.priv).catch(() => {}); }
      closeModal(); toast("Order placed. The seller has been asked to accept it."); S.tab = "purchases"; go("account");
    } catch (err) { $("#oErr").textContent = err.message; busy(btn, false); }
  };
}
function openModal() { $("#modal").classList.remove("hide"); document.body.style.overflow = "hidden"; $("#modalClose").focus(); }
function closeModal() { $("#modal").classList.add("hide"); document.body.style.overflow = ""; }

/* ---------- auth ---------- */
function renderLogin() {
  renderNav();
  $("#view").innerHTML = `<section class="page auth"><h1>Welcome back</h1><p class="muted">Log in to post items and buy.</p>
    <form class="form" id="lf">
      <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required></div>
      <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <div class="err" id="lErr"></div>
      <button class="btn primary" type="submit">Log in</button>
      <button class="btn ghost" type="button" id="forgot">Forgot password?</button>
      <p class="muted">New here? <a href="#join">Create a free account</a></p></form></section>`;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"); busy(b, true, "Logging in…");
    try { await S.be.login($("#em").value, $("#pw").value); toast("Logged in"); go(S.after || "browse"); S.after = null; }
    catch (err) { $("#lErr").textContent = err.message; busy(b, false); }
  };
  $("#forgot").onclick = async () => {
    const em = $("#em").value; if (!em) return ($("#lErr").textContent = "Type your email first, then press Forgot password.");
    try { await S.be.resetPassword(em); toast("Password reset email sent."); } catch (err) { $("#lErr").textContent = err.message; }
  };
}
function profileFields(p = {}, priv = {}) {
  return `<div class="field"><label for="name">Display name</label><input id="name" required maxlength="40" value="${esc(p.name)}" placeholder="e.g. Sam T."></div>
    <div class="row2"><div class="field"><label for="suburb">Suburb</label><input id="suburb" required maxlength="40" value="${esc(p.suburb)}"></div>
      <div class="field"><label for="postcode">Postcode</label><input id="postcode" inputmode="numeric" maxlength="10" value="${esc(p.postcode)}"></div></div>
    <div class="field"><label for="phoneP">Phone (private, only shared with people you trade with)</label><input id="phoneP" type="tel" value="${esc(priv.phone)}"></div>
    <div class="field"><label for="bio">About you (optional)</label><textarea id="bio" maxlength="400" placeholder="What you usually sell, when you're free for pickups…">${esc(p.bio)}</textarea></div>`;
}
const readProfile = () => ({ name: $("#name").value.trim(), suburb: $("#suburb").value.trim(), postcode: $("#postcode").value.trim(), bio: $("#bio").value.trim() });
function renderJoin() {
  if (S.user && S.profile) return go("browse");
  $("#view").innerHTML = `<section class="page auth"><h1>Create your account</h1><p class="muted">Free for everyone. You only pay a ${pct}% fee when something you sell is bought.</p>
    <form class="form" id="jf">
      ${S.user ? "" : `<div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required></div>
      <div class="field"><label for="pw">Password (6+ characters)</label><input id="pw" type="password" minlength="6" autocomplete="new-password" required></div>`}
      ${profileFields()}
      <div class="err" id="jErr"></div>
      <button class="btn primary" type="submit">Create account</button>
      <p class="muted">Already a member? <a href="#login">Log in</a></p></form></section>`;
  $("#jf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"); const p = readProfile(), phone = $("#phoneP").value.trim();
    if (!p.name || !p.suburb) return ($("#jErr").textContent = "Please add a display name and suburb.");
    busy(b, true, "Creating account…"); S.joining = true;
    try {
      const u = S.user || (await S.be.register($("#em").value, $("#pw").value));
      const prof = { ...p, createdAt: Date.now() };
      await S.be.saveProfile(u.uid, prof); await S.be.savePrivate(u.uid, { phone, email: u.email });
      S.profile = prof; S.priv = { phone, email: u.email };
      toast(`Welcome to ${cfg.appName || "AAAP"}, ${p.name}!`);
      setTimeout(() => { S.joining = false; go("browse"); }, 300); // let the sign-in settle first
    } catch (err) { S.joining = false; $("#jErr").textContent = err.message; busy(b, false); if (S.user) route(); }
  };
}

/* ---------- sell ---------- */
async function compress(file, max = 800, q = 0.7) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); await new Promise((r, j) => { im.onload = r; im.onerror = j; im.src = url; });
    const s = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas");
    c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", q);
  } finally { URL.revokeObjectURL(url); }
}
function renderSell() {
  const l = S.editingId ? S.listings.find((x) => x.id === S.editingId && x.sellerId === S.user.uid) : null;
  if (!l) S.editingId = null;
  S.draft = [...(l?.photos || [])];
  const v = l || { suburb: S.profile.suburb, postcode: S.profile.postcode, pickup: true, category: "Other", condition: "Good" };
  $("#view").innerHTML = `<section class="page"><h1>${l ? "Edit your listing" : "Post an item"}</h1>
    <p class="muted">Free to post. When it sells, ${cfg.appName || "AAAP"} keeps ${pct}% of the item price.</p>
    <form class="form" id="sf">
      <div class="field"><span class="lbl">Photos (up to 4)</span><div class="photos" id="ph"></div>
        <input type="file" id="file" accept="image/*" multiple><span class="hint">Photos are resized automatically.</span></div>
      <div class="field"><label for="title">Title</label><input id="title" required maxlength="80" value="${esc(v.title)}" placeholder="e.g. Oak dining table, seats 6"></div>
      <div class="row2">
        <div class="field"><label for="cat">Category</label><select id="cat">${CATS.map((c) => `<option ${v.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <div class="field"><label for="cond">Condition</label><select id="cond">${CONDS.map((c) => `<option ${v.condition === c ? "selected" : ""}>${c}</option>`).join("")}</select></div></div>
      <div class="row2">
        <div class="field"><label for="price">Price (${esc(cfg.currency || "AUD")})</label><input id="price" inputmode="decimal" value="${v.price ? (v.price / 100).toFixed(2) : ""}" placeholder="0 for free"></div>
        <div class="field"><span class="lbl">You receive</span><div class="sum" id="earn" style="min-height:48px;padding:12px 14px"></div></div></div>
      <div class="field"><label for="desc">Description</label><textarea id="desc" maxlength="2000" placeholder="Size, age, any marks, why you're selling">${esc(v.description)}</textarea></div>
      <div class="row2"><div class="field"><label for="sub">Pickup suburb</label><input id="sub" required value="${esc(v.suburb)}"></div>
        <div class="field"><label for="pc">Postcode</label><input id="pc" value="${esc(v.postcode)}"></div></div>
      <span class="lbl">How can buyers get it?</span>
      <label class="opt"><input type="checkbox" id="pickup" ${v.pickup ? "checked" : ""}><span><b>Pickup</b><br><span class="muted small">Buyer collects from you.</span></span></label>
      <label class="opt"><input type="checkbox" id="delivery" ${v.delivery ? "checked" : ""}><span><b>Delivery</b><br><span class="muted small">You deliver it and charge a delivery fee.</span></span></label>
      <div class="field ${v.delivery ? "" : "hide"}" id="feeF"><label for="fee">Delivery fee (${esc(cfg.currency || "AUD")})</label><input id="fee" inputmode="decimal" value="${v.deliveryFee ? (v.deliveryFee / 100).toFixed(2) : ""}" placeholder="0 for free delivery"></div>
      <div class="err" id="sErr"></div>
      <div class="badges"><button class="btn primary" type="submit">${l ? "Save changes" : "Post item"}</button>
        ${l ? `<button class="btn" type="button" id="del">Delete listing</button>` : ""}<a class="btn ghost" href="#account">Cancel</a></div>
    </form></section>`;
  const drawPh = () => {
    $("#ph").innerHTML = S.draft.map((p, i) => `<div class="p"><img src="${esc(img(p))}" alt=""><button type="button" data-i="${i}" aria-label="Remove photo">×</button></div>`).join("");
  };
  const drawEarn = () => {
    const p = toCents($("#price").value), c = commissionOn(p);
    $("#earn").innerHTML = p ? `<div><span>${money(p - c)}</span><span class="muted small">after ${money(c)} fee</span></div>` : `<div><span class="muted">Free item, no fee</span></div>`;
  };
  drawPh(); drawEarn();
  $("#ph").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { S.draft.splice(+b.dataset.i, 1); drawPh(); } };
  $("#price").oninput = drawEarn;
  $("#delivery").onchange = (e) => $("#feeF").classList.toggle("hide", !e.target.checked);
  $("#file").onchange = async (e) => {
    for (const f of [...e.target.files].slice(0, 4 - S.draft.length)) { try { S.draft.push(await compress(f)); } catch { toast("One photo couldn't be read."); } }
    e.target.value = ""; drawPh();
  };
  if (l) $("#del").onclick = async () => {
    if (l.status === "reserved") return toast("This item has an open order. Decline or complete it first in My account → Sales.");
    if (!confirm("Delete this listing?")) return;
    await S.be.deleteListing(l.id); S.editingId = null; toast("Listing deleted"); go("account");
  };
  $("#sf").onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#sErr"), b = e.target.querySelector("[type=submit]");
    const data = {
      title: $("#title").value.trim(), category: $("#cat").value, condition: $("#cond").value,
      price: toCents($("#price").value), description: $("#desc").value.trim(),
      suburb: $("#sub").value.trim(), postcode: $("#pc").value.trim(),
      pickup: $("#pickup").checked, delivery: $("#delivery").checked,
      deliveryFee: $("#delivery").checked ? toCents($("#fee").value) : 0,
      photos: S.draft, updatedAt: Date.now(),
    };
    if (!data.title) return (err.textContent = "Add a title.");
    if (!data.pickup && !data.delivery) return (err.textContent = "Choose pickup, delivery or both.");
    if (JSON.stringify(data.photos).length > 900000) return (err.textContent = "Photos are too large together. Remove one and try again.");
    busy(b, true, l ? "Saving…" : "Posting…");
    try {
      if (l) await S.be.updateListing(l.id, data);
      else await S.be.addListing({ ...data, sellerId: S.user.uid, sellerName: S.profile.name, status: "available", buyerId: null, createdAt: Date.now() });
      S.editingId = null; S.draft = []; toast(l ? "Listing updated" : "Your item is live!"); S.tab = "listings"; go(l ? "account" : "browse");
    } catch (x) { err.textContent = x.message; busy(b, false); }
  };
}

/* ---------- account ---------- */
function renderAccount(mustFinish) {
  $("#view").innerHTML = `<section class="page"><h1>${mustFinish ? "Finish your profile" : "My account"}</h1>
    <p class="muted">${esc(S.user.email)} · <button class="btn small" id="logout">Log out</button></p>
    ${mustFinish ? "" : `<div class="tabs" role="tablist">${[["profile", "Profile"], ["listings", "My listings"], ["purchases", "Purchases"], ["sales", "Sales"]]
      .map(([k, t]) => `<button class="tab" role="tab" data-t="${k}" aria-selected="${S.tab === k}">${t}</button>`).join("")}</div>`}
    <div id="tab"></div></section>`;
  if (mustFinish) S.tab = "profile";
  $("#logout").onclick = logout;
  const tabs = $(".tabs"); if (tabs) tabs.onclick = (e) => { const b = e.target.closest(".tab"); if (!b) return; S.tab = b.dataset.t; tabs.querySelectorAll(".tab").forEach((x) => x.setAttribute("aria-selected", x === b)); renderTab(); };
  renderTab();
}
function renderTab() {
  const box = $("#tab"); if (!box) return;
  if (S.tab === "profile") {
    if (box.querySelector("#pf")) return; // don't wipe a form being typed in
    box.innerHTML = `<form class="form" id="pf">${profileFields(S.profile || {}, S.priv || {})}<div class="err" id="pErr"></div>
      <button class="btn primary" type="submit">Save profile</button></form>`;
    $("#pf").onsubmit = async (e) => {
      e.preventDefault(); const p = readProfile(), phone = $("#phoneP").value.trim(), b = e.target.querySelector("[type=submit]");
      if (!p.name || !p.suburb) return ($("#pErr").textContent = "Please add a display name and suburb.");
      busy(b, true);
      try {
        const first = !S.profile; const prof = { ...(S.profile || { createdAt: Date.now() }), ...p };
        await S.be.saveProfile(S.user.uid, prof); await S.be.savePrivate(S.user.uid, { ...(S.priv || {}), phone, email: S.user.email });
        S.profile = prof; S.priv = { ...(S.priv || {}), phone }; toast("Profile saved"); busy(b, false);
        if (first) go("browse");
      } catch (x) { $("#pErr").textContent = x.message; busy(b, false); }
    };
    return;
  }
  if (S.tab === "listings") {
    const mine = S.listings.filter((l) => l.sellerId === S.user.uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    box.innerHTML = mine.length ? `<div class="list">${mine.map((l) => `<div class="item">
        <div class="mini">${img(l.photos?.[0]) ? `<img src="${esc(img(l.photos[0]))}" alt="">` : initial(l.title)}</div>
        <div><b>${esc(l.title)}</b><div class="muted small">${l.price ? money(l.price) : "Free"} · posted ${date(l.createdAt)}</div>
          <span class="pill ${l.status === "sold" ? "completed" : l.status === "reserved" ? "pending" : "accepted"}">${l.status === "available" ? "Available" : l.status === "reserved" ? "Reserved" : "Sold"}</span></div>
        <div class="acts"><button class="btn small" data-edit="${esc(l.id)}">Edit</button></div></div>`).join("")}</div>`
      : `<div class="empty"><h3>You haven't posted anything yet</h3><a class="btn primary" href="#sell">+ Post an item</a></div>`;
    box.onclick = (e) => { const b = e.target.closest("[data-edit]"); if (b) { S.editingId = b.dataset.edit; go("sell"); } };
    return;
  }
  const buying = S.tab === "purchases";
  const rows = S.orders.filter((o) => (buying ? o.buyerId : o.sellerId) === S.user.uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const label = { pending: "Waiting for seller", accepted: "Accepted", completed: "Completed", cancelled: "Cancelled" };
  box.innerHTML = rows.length ? `<div class="list">${rows.map((o) => {
    const who = buying ? `Seller: ${esc(o.sellerName)}` : `Buyer: ${esc(o.buyerName)}`;
    const how = o.method === "delivery" ? `Delivery to ${esc(o.address)}` : `Pickup in ${esc(o.sellerSuburb)}`;
    const contact = o.status === "accepted" ? (buying ? (o.sellerPhone ? ` · Call seller: <b>${esc(o.sellerPhone)}</b>` : "") : ` · Call buyer: <b>${esc(o.buyerPhone)}</b>`) : "";
    const money1 = buying ? `You pay ${money(o.total)}` : `You receive ${money(o.sellerPayout)} <span class="muted">(${money(o.total)} − ${money(o.commission)} fee)</span>`;
    let acts = "";
    if (buying && o.status === "pending") acts = `<button class="btn small" data-a="cancel" data-id="${esc(o.id)}">Cancel order</button>`;
    if (!buying && o.status === "pending") acts = `<button class="btn small primary" data-a="accept" data-id="${esc(o.id)}">Accept</button><button class="btn small" data-a="decline" data-id="${esc(o.id)}">Decline</button>`;
    if (!buying && o.status === "accepted") acts = `<button class="btn small primary" data-a="complete" data-id="${esc(o.id)}">Mark as handed over</button><button class="btn small" data-a="decline" data-id="${esc(o.id)}">Cancel</button>`;
    return `<div class="item"><div class="mini">${initial(o.listingTitle)}</div>
      <div><b>${esc(o.listingTitle)}</b> <span class="pill ${o.status}">${label[o.status] || esc(o.status)}</span>
        <div class="small">${money1}</div>
        <div class="muted small">${who} · ${how}${contact} · ${date(o.createdAt)}</div>
        ${o.note ? `<div class="muted small">“${esc(o.note)}”</div>` : ""}</div>
      <div class="acts">${acts}</div></div>`;
  }).join("")}</div>`
    : `<div class="empty"><h3>${buying ? "No purchases yet" : "No sales yet"}</h3><p class="muted">${buying ? "Find something you like and place an order." : "When someone orders your item it shows up here for you to accept."}</p><a class="btn primary" href="#${buying ? "browse" : "sell"}">${buying ? "Browse items" : "+ Post an item"}</a></div>`;
  box.onclick = async (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const o = S.orders.find((x) => x.id === b.dataset.id); if (!o) return;
    const now = Date.now(); busy(b, true, "…");
    try {
      if (b.dataset.a === "accept") {
        let phone = S.priv?.phone;
        if (!phone) { phone = prompt("Your phone number, shared with this buyer:") || ""; if (!phone) return busy(b, false); S.priv = { ...(S.priv || {}), phone }; await S.be.savePrivate(S.user.uid, S.priv); }
        await S.be.updateOrder(o.id, { status: "accepted", sellerPhone: phone, updatedAt: now });
        toast("Accepted. The buyer can now see your phone number.");
      } else if (b.dataset.a === "complete") {
        await S.be.updateOrder(o.id, { status: "completed", updatedAt: now }, o.listingId, { status: "sold", updatedAt: now });
        toast("Sale completed. Nice one!");
      } else if (b.dataset.a === "decline" || b.dataset.a === "cancel") {
        if (!confirm(b.dataset.a === "cancel" ? "Cancel this order?" : "Cancel this sale? The item goes back on the market.")) return busy(b, false);
        await S.be.updateOrder(o.id, { status: "cancelled", updatedAt: now }, o.listingId, { status: "available", buyerId: null, updatedAt: now });
        toast("Order cancelled. The item is available again.");
      }
    } catch (x) { toast(x.message); busy(b, false); }
  };
}

/* ---------- admin earnings ---------- */
function renderAdmin() {
  const all = [...S.allOrders].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const sum = (arr, k) => arr.reduce((t, o) => t + (o[k] || 0), 0);
  const done = all.filter((o) => o.status === "completed"), open = all.filter((o) => o.status === "pending" || o.status === "accepted");
  const live = S.listings.filter((l) => l.status !== "sold").length;
  $("#view").innerHTML = `<section class="page"><h1>Earnings</h1>
    <p class="muted">Commission is ${pct}% of each item price, counted when the seller marks the order handed over.${S.be.mode === "demo" ? " In demo mode this shows orders from this browser only." : ""}</p>
    <div class="stats">
      <div class="stat hot"><div class="muted">Commission earned</div><div class="n">${money(sum(done, "commission"))}</div><div class="small">${done.length} completed sale${done.length === 1 ? "" : "s"}</div></div>
      <div class="stat"><div class="muted">Commission pending</div><div class="n">${money(sum(open, "commission"))}</div><div class="small">${open.length} open order${open.length === 1 ? "" : "s"}</div></div>
      <div class="stat"><div class="muted">Total sales value</div><div class="n">${money(sum(done, "price"))}</div><div class="small">items only, excluding delivery</div></div>
      <div class="stat"><div class="muted">Live listings</div><div class="n">${live}</div><div class="small">${S.listings.length} posted in total</div></div>
    </div>
    <h2>All orders</h2>
    ${all.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Item</th><th>Buyer</th><th>Seller</th><th>Method</th><th class="num">Price</th><th class="num">Commission</th><th>Status</th></tr></thead><tbody>
      ${all.map((o) => `<tr><td>${date(o.createdAt)}</td><td>${esc(o.listingTitle)}</td><td>${esc(o.buyerName)}</td><td>${esc(o.sellerName)}</td><td>${o.method === "delivery" ? "Delivery" : "Pickup"}</td><td class="num">${money(o.price)}</td><td class="num">${money(o.commission)}</td><td><span class="pill ${esc(o.status)}">${esc(o.status)}</span></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty"><h3>No orders yet</h3><p class="muted">Orders show up here as soon as buyers place them.</p></div>`}
  </section>`;
}
