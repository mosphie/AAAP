import { cfg, S, $, $$, esc, img, money, dateStr, initial, go, toast, busy, TYPES, priceLabel, ratingFor, stars, availLabel, pct } from "./core.js";
import { statusPill } from "./activity.js";

let tab = "details";

/* ---------------- login / join ---------------- */
export function renderLogin() {
  $("#view").innerHTML = `<section class="page auth"><h1>Welcome back</h1><p class="muted">Log in to list, hire, buy and book.</p>
    <form class="form" id="lf">
      <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required></div>
      <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <div class="err" id="lErr"></div>
      <button class="btn primary" type="submit">Log in</button>
      <button class="btn ghost" type="button" id="forgot">Forgot password?</button>
      <p class="muted">New to AAT? <a href="#join">Create a free account</a></p></form></section>`;
  $("#lf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"); busy(b, true, "Logging in…");
    try { await S.be.login($("#em").value, $("#pw").value); toast("Logged in"); const to = S.after || "home"; S.after = null; go(to); }
    catch (x) { $("#lErr").textContent = x.message; busy(b, false); }
  };
  $("#forgot").onclick = async () => {
    const em = $("#em").value; if (!em) return ($("#lErr").textContent = "Type your email first, then press Forgot password.");
    try { await S.be.resetPassword(em); toast("Password reset email sent."); } catch (x) { $("#lErr").textContent = x.message; }
  };
}

const detailFields = (p = {}, pv = {}) => `
  <div class="field"><label for="name">Display name</label><input id="name" maxlength="40" value="${esc(p.name)}" placeholder="e.g. Josh M."></div>
  <div class="row2"><div class="field"><label for="suburb">Suburb</label><input id="suburb" maxlength="40" value="${esc(p.suburb)}"></div>
    <div class="field"><label for="postcode">Postcode</label><input id="postcode" inputmode="numeric" maxlength="10" value="${esc(p.postcode)}"></div></div>
  <div class="field"><label for="phone">Mobile (private: only shared with people you transact with)</label><input id="phone" type="tel" value="${esc(pv.phone)}"></div>
  <div class="field"><label for="bio">About you (optional)</label><textarea id="bio" maxlength="400" placeholder="What you offer, when you're usually free">${esc(p.bio)}</textarea></div>
  <label class="opt"><input type="checkbox" id="biz" ${p.isBusiness ? "checked" : ""}><span><b>I'm listing as a business</b><br><span class="muted small">Shown on your profile. Add your business name and ABN.</span></span></label>
  <div class="row2 ${p.isBusiness ? "" : "hide"}" id="bizF"><div class="field"><label for="bizName">Business name</label><input id="bizName" value="${esc(p.businessName)}"></div>
    <div class="field"><label for="abn">ABN</label><input id="abn" inputmode="numeric" value="${esc(pv.abn)}"></div></div>`;
const readDetails = () => ({
  pub: { name: $("#name").value.trim(), suburb: $("#suburb").value.trim(), postcode: $("#postcode").value.trim(), bio: $("#bio").value.trim(), isBusiness: $("#biz").checked, businessName: $("#biz").checked ? $("#bizName").value.trim() : "" },
  priv: { phone: $("#phone").value.trim(), abn: $("#biz").checked ? $("#abn").value.trim() : "" },
});
const bindBiz = () => { $("#biz").onchange = (e) => $("#bizF").classList.toggle("hide", !e.target.checked); };

export function renderJoin(mustFinish) {
  if (S.user && S.profile) return go("home");
  $("#view").innerHTML = `<section class="page auth"><h1>${mustFinish ? "Finish your profile" : "Join AAT"}</h1>
    <p class="muted">One free account to hire, buy, book <i>and</i> list your own things and services.</p>
    <form class="form" id="jf">
      ${S.user ? `<p class="muted">Signed in as ${esc(S.user.email)}</p>` : `<div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required></div>
      <div class="field"><label for="pw">Password (6+ characters)</label><input id="pw" type="password" minlength="6" autocomplete="new-password" required></div>`}
      ${detailFields()}
      <label class="opt"><input type="checkbox" id="terms"><span>I'm 18 or older and agree to the AAT terms, privacy policy and prohibited-items rules.</span></label>
      <div class="err" id="jErr"></div>
      <button class="btn primary" type="submit">${mustFinish ? "Save profile" : "Create account"}</button>
      ${S.user ? `<button class="btn ghost" type="button" id="out">Log out</button>` : `<p class="muted">Already a member? <a href="#login">Log in</a></p>`}</form></section>`;
  bindBiz();
  const out = $("#out"); if (out) out.onclick = () => S.be.logout();
  $("#jf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"), { pub, priv } = readDetails(), err = $("#jErr");
    if (!pub.name || !pub.suburb) return (err.textContent = "Please add a display name and suburb.");
    if (priv.phone.replace(/\D/g, "").length < 8) return (err.textContent = "Please add a mobile number.");
    if (!$("#terms").checked) return (err.textContent = "Please accept the terms to continue.");
    busy(b, true, "Creating account…"); S.joining = true;
    try {
      const u = S.user || (await S.be.register($("#em").value, $("#pw").value));
      const prof = { ...pub, createdAt: Date.now() };
      await S.be.set("profiles/" + u.uid, prof); await S.be.set("private/" + u.uid, { ...priv, email: u.email, addresses: [] }, true);
      S.profile = prof; S.priv = { ...priv, email: u.email, addresses: [] };
      toast(`Welcome to AAT, ${pub.name}!`);
      setTimeout(() => { S.joining = false; const to = S.after || "home"; S.after = null; go(to); }, 300);
    } catch (x) { S.joining = false; err.textContent = x.message; busy(b, false); }
  };
}

/* ---------------- profile ---------------- */
export function renderProfile() {
  const r = ratingFor(S.user.uid);
  $("#view").innerHTML = `<section class="page">
    <div class="who" style="background:none;padding:0;margin-bottom:6px"><span class="avatar" style="width:64px;height:64px;font-size:26px">${initial(S.profile.name)}</span>
      <div><h1 style="margin:0">${esc(S.profile.name)}</h1><div class="meta">${stars(r.avg, r.count)}<span>${esc(S.profile.suburb)}</span>${S.profile.isBusiness ? `<span class="pill">Business${S.profile.businessName ? ": " + esc(S.profile.businessName) : ""}</span>` : ""}<span>Member since ${esc(dateStr(S.profile.createdAt))}</span></div></div></div>
    ${S.suspended ? `<p class="err">Your account is suspended. You can't list or book until AAT support reviews it.</p>` : ""}
    <div class="tabs" role="tablist" id="ptabs">${[["details", "Details"], ["listings", "My listings"], ["earnings", "Earnings"], ["history", "History"], ["reviews", "Reviews"], ["settings", "Settings"]]
      .map(([k, t]) => `<button class="tab" role="tab" data-t="${k}" aria-selected="${tab === k}">${t}</button>`).join("")}</div>
    <div id="ptab"></div></section>`;
  $("#ptabs").onclick = (e) => { const b = e.target.closest(".tab"); if (!b) return; tab = b.dataset.t; $$("#ptabs .tab").forEach((x) => x.setAttribute("aria-selected", x === b)); drawTab(true); };
  drawTab(true);
}
export function refreshProfile() { if ($("#ptab") && tab !== "details" && tab !== "settings") drawTab(false); }

function drawTab() {
  const box = $("#ptab"); if (!box) return;
  const uid = S.user.uid;
  if (tab === "details") {
    const v = S.user.verified;
    box.innerHTML = `<div class="row2" style="align-items:start;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <form class="form" id="pf">${detailFields(S.profile, S.priv || {})}<div class="err" id="pErr"></div><button class="btn primary" type="submit">Save details</button></form>
      <div class="form">
        <fieldset><legend>Verification</legend>
          <div class="facts" style="display:grid"><span>${v ? "✓ Email verified" : "Email not verified yet"}</span>
          ${!v && S.be.mode === "live" ? `<button class="btn small" id="verify" type="button">Resend verification email</button>` : ""}
          <span>${S.priv?.phone ? "✓ Mobile added" : "No mobile yet"} <span class="muted small">(SMS check before launch)</span></span>
          <span class="muted small">ID verification: coming in Phase 2</span></div></fieldset>
        <fieldset><legend>Saved addresses</legend><div id="addrList" class="list"></div>
          <form id="addrForm" style="display:flex;gap:8px"><input id="newAddr" class="locbtn" style="flex:1;border-radius:12px" placeholder="Street, suburb, postcode" aria-label="New address"><button class="btn">Add</button></form>
          <span class="hint">Private. Used for deliveries and services at your place.</span></fieldset>
      </div></div>`;
    bindBiz();
    const ver = $("#verify"); if (ver) ver.onclick = async () => { try { await S.be.sendVerification(); toast("Verification email sent"); } catch (x) { toast(x.message); } };
    const drawAddr = () => {
      const a = S.priv?.addresses || [];
      $("#addrList").innerHTML = a.length ? a.map((x, i) => `<div class="pills" style="justify-content:space-between;align-items:center"><span>${esc(x)}</span><button class="btn small" data-i="${i}">Remove</button></div>`).join("") : `<span class="muted small">None saved yet.</span>`;
    };
    drawAddr();
    const saveAddr = async (list) => { S.priv = { ...(S.priv || {}), addresses: list }; await S.be.set("private/" + uid, { addresses: list }, true); drawAddr(); };
    $("#addrList").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) saveAddr((S.priv.addresses || []).filter((_, i) => i !== +b.dataset.i)); };
    $("#addrForm").onsubmit = (e) => { e.preventDefault(); const t = $("#newAddr").value.trim(); if (t.length < 6) return; $("#newAddr").value = ""; saveAddr([...(S.priv?.addresses || []), t]); };
    $("#pf").onsubmit = async (e) => {
      e.preventDefault(); const b = e.target.querySelector("[type=submit]"), { pub, priv } = readDetails();
      if (!pub.name || !pub.suburb) return ($("#pErr").textContent = "Please add a display name and suburb.");
      busy(b, true);
      try { await S.be.set("profiles/" + uid, pub, true); await S.be.set("private/" + uid, priv, true); S.profile = { ...S.profile, ...pub }; S.priv = { ...(S.priv || {}), ...priv }; toast("Details saved"); }
      catch (x) { $("#pErr").textContent = x.message; }
      busy(b, false);
    };
    return;
  }
  if (tab === "listings") {
    const mine = S.listings.filter((l) => l.providerId === uid).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    box.innerHTML = mine.length ? `<div class="list">${mine.map((l) => `<div class="row" style="cursor:default">
        <div class="mini">${img(l.photos?.[0]) ? `<img src="${esc(img(l.photos[0]))}" alt="">` : initial(l.title)}</div>
        <div><b>${esc(l.title)}</b> <span class="ttag ${esc(l.type)}" style="position:static;font-size:11px">${TYPES[l.type]?.short}</span>
          <div class="muted small">${priceLabel(l)} · ${l.type === "buy" ? `${esc(l.quantity)} in stock · ` : ""}${esc(availLabel(l))}</div>
          <span class="st ${l.status === "active" ? "completed" : l.status === "removed" ? "cancelled" : "requested"}">${l.status === "active" ? "Live" : l.status === "removed" ? "Removed by AAT" : "Paused"}</span></div>
        <div class="acts"><button class="btn small" data-on="${esc(l.id)}">${l.online === false ? "Set available" : "Set unavailable"}</button><button class="btn small" data-edit="${esc(l.id)}">Edit</button></div></div>`).join("")}</div>`
      : `<div class="empty"><h3>No listings yet</h3><p class="muted">Turn the things you own and the skills you have into income.</p><a class="btn primary" href="#list">+ List something</a></div>`;
    box.onclick = async (e) => {
      const ed = e.target.closest("[data-edit]"); if (ed) { S.editingId = ed.dataset.edit; return go("list"); }
      const on = e.target.closest("[data-on]"); if (on) { const l = S.listings.find((x) => x.id === on.dataset.on); await S.be.update("listings/" + l.id, { online: l.online === false, updatedAt: Date.now() }); toast("Availability updated"); }
    };
    return;
  }
  if (tab === "earnings") {
    const prov = S.orders.filter((o) => o.providerId === uid);
    const done = prov.filter((o) => o.status === "completed"), pend = prov.filter((o) => ["accepted", "handedover"].includes(o.status));
    const sum = (a, k) => a.reduce((t, o) => t + (o[k] || 0), 0);
    box.innerHTML = `<div class="stats">
      <div class="stat hot"><div class="muted">Earned</div><div class="n">${money(sum(done, "providerPayout"))}</div><div class="small">${done.length} completed</div></div>
      <div class="stat"><div class="muted">On the way</div><div class="n">${money(sum(pend, "providerPayout"))}</div><div class="small">${pend.length} in progress</div></div>
      <div class="stat"><div class="muted">AAT commission paid</div><div class="n">${money(sum(done, "commission"))}</div><div class="small">${pct(cfg.commissionRate ?? 0.1)} of item and service value</div></div></div>
      <fieldset><legend>Payout account</legend><p class="muted" style="margin:0">Payouts are simulated in this test version. Before launch, providers connect a bank account through Stripe Connect and are paid automatically after each completed transaction.</p></fieldset>`;
    return;
  }
  if (tab === "history") {
    const all = [...S.orders].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    box.innerHTML = all.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Item</th><th>Type</th><th>Role</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>${all.map((o) => {
      const p = o.providerId === uid;
      return `<tr data-o="${esc(o.id)}" style="cursor:pointer"><td class="nowrap">${esc(dateStr(o.createdAt))}</td><td>${esc(o.listingTitle)}</td><td>${TYPES[o.type]?.short}</td><td>${p ? "Provider" : "Customer"}</td><td>${statusPill(o)}</td><td class="num">${p ? "+" + money(o.providerPayout) : "−" + money(o.total)}</td></tr>`;
    }).join("")}</tbody></table></div>` : `<div class="empty"><h3>No transactions yet</h3></div>`;
    box.onclick = (e) => { const r = e.target.closest("[data-o]"); if (r) go("order-" + r.dataset.o); };
    return;
  }
  if (tab === "reviews") {
    const rs = S.reviews.filter((x) => x.revieweeId === uid).sort((a, b) => b.createdAt - a.createdAt);
    box.innerHTML = rs.length ? `<div class="list">${rs.map((x) => `<div class="row" style="grid-template-columns:1fr;cursor:default"><div><span class="stars">${"★".repeat(x.rating)}${"☆".repeat(5 - x.rating)}</span> <b>${esc(x.reviewerName)}</b> <span class="muted small">as ${x.role === "provider" ? "provider" : "customer"} · ${esc(dateStr(x.createdAt))}</span>${x.text ? `<p style="margin:4px 0 0">${esc(x.text)}</p>` : ""}</div></div>`).join("")}</div>`
      : `<div class="empty"><h3>No reviews yet</h3><p class="muted">Reviews come from completed transactions only.</p></div>`;
    return;
  }
  if (tab === "settings") {
    box.innerHTML = `<div class="form">
      <fieldset><legend>Account</legend><p style="margin:0">${esc(S.user.email)}</p><div class="pills"><button class="btn" id="reset">Change password</button><button class="btn" id="logout">Log out</button></div></fieldset>
      <fieldset><legend>Payment methods</legend><p class="muted" style="margin:0">Simulated in this test version. Card payments through Stripe come before launch.</p></fieldset>
      <fieldset><legend>Notifications</legend><p class="muted" style="margin:0">You get alerts in the app when a request arrives or an order changes. Push and email alerts come with the phone apps.</p></fieldset>
      <fieldset><legend>Support</legend><p class="muted" style="margin:0">Problem with an order? Open it in Activity and press <b>Report a problem</b>. AAT support reviews the messages and condition records.</p></fieldset></div>`;
    $("#logout").onclick = async () => { await S.be.logout(); toast("Logged out"); go("home"); };
    $("#reset").onclick = async () => { try { await S.be.resetPassword(S.user.email); toast("Password reset email sent"); } catch (x) { toast(x.message); } };
  }
}
