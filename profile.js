import { cfg, S, $, $$, esc, img, money, dateStr, initial, go, toast, busy, TYPES, priceLabel, ratingFor, buyerRatingFor, stars, availLabel, pct, myProfile, publishProfile, profilePrivacy, setBlocked, isSeller } from "./core.js";
import { statusPill } from "./activity.js";
import { AGREEMENTS, legalInfo } from "./legal.js";
import { trustSectionHtml, bindTrustSection, badgesHtml } from "./trust.js";
import { sellerSetup, sellerOff } from "./sell.js";
import { passwordProblem, loginWait, loginFailed, loginOk, waitText, mountCaptcha, securitySettingsHtml, bindSecuritySettings } from "./security.js";

let tab = "details";

/* ---------------- login / join ---------------- */
export function renderLogin() {
  $("#view").innerHTML = `<section class="page auth"><h1>Welcome back</h1><p class="muted">Log in to list, hire, buy and book.</p>
    <form class="form" id="lf">
      <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required></div>
      <div class="field"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>
      <div id="cap"></div>
      <div class="err" id="lErr" role="alert"></div>
      <button class="btn primary" type="submit">Log in</button>
      <button class="btn ghost" type="button" id="forgot">Forgot password?</button>
      <p class="muted">New to AAT? <a href="#join">Create a free account</a></p></form></section>`;
  const cap = mountCaptcha($("#cap"));
  $("#lf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"), err = $("#lErr");
    const w = loginWait(); if (w) return (err.textContent = waitText(w));
    let captchaToken = null; try { captchaToken = cap.token(); } catch (x) { return (err.textContent = x.message); }
    busy(b, true, "Logging in…");
    try {
      await S.be.login($("#em").value, $("#pw").value, { captchaToken }); loginOk();
      if (!(S.be.mfaNeeded && (await S.be.mfaNeeded().catch(() => false)))) toast("Logged in");
      const to = S.after || "home"; S.after = null; go(to);
    } catch (x) {
      // Same message for a wrong email and a wrong password, so nobody can test which emails have accounts.
      if (/incorrect/i.test(x.message)) loginFailed();
      const w2 = loginWait(); err.textContent = w2 ? waitText(w2) : x.message; cap.reset(); busy(b, false);
    }
  };
  $("#forgot").onclick = async () => {
    const em = $("#em").value.trim(), err = $("#lErr");
    if (!/^\S+@\S+\.\S+$/.test(em)) return (err.textContent = "Type your email first, then press Forgot password.");
    let captchaToken = null; try { captchaToken = cap.token(); } catch (x) { return (err.textContent = x.message); }
    try { await S.be.resetPassword(em, { captchaToken }); err.textContent = ""; toast("If there's an account for that email, we've sent a reset link."); }
    catch (x) { err.textContent = /demo mode/i.test(x.message) || /Too many/i.test(x.message) ? x.message : "If there's an account for that email, we've sent a reset link."; }
    cap.reset();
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

/* ---------------- sign-up in steps: login → age → agreements → profile ---------------- */
const J = { step: 1, email: "", pw: "", ageOk: false, agreed: {}, marketing: false };
const ageFrom = (y, m, d) => { const b = new Date(y, m - 1, d), n = new Date(); if (b.getFullYear() !== +y || b.getMonth() !== m - 1 || b.getDate() !== +d) return null; let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
export const requiredAgreements = () => AGREEMENTS.filter((a) => a.required);
function strength(pw) {
  let sc = 0; if (pw.length >= 10) sc++; if (pw.length >= 14) sc++; if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) sc++; if (/\d/.test(pw)) sc++; if (/[^A-Za-z0-9]/.test(pw)) sc++;
  if (/^(password|qwerty|123456|aat)/i.test(pw)) sc = 0;
  return sc;
}
// Consent records: one row per document per decision, never edited (evidence of what was agreed, and when).
export function consentRows(uid, decisions, method, at = Date.now()) {
  const v = legalInfo().termsVersion;
  return decisions.map(([doc, accepted]) => ({ userId: uid, doc, version: v, accepted: !!accepted, method, at }));
}
export async function saveConsents(rows) {
  for (const r of rows) await S.be.add("consents", r);
  // Update the local copy straight away, so the app doesn't wait for the database to send the list back.
  const have = new Set((S.consents || []).map((c) => c.doc + "|" + c.version + "|" + c.at));
  S.consents = [...(S.consents || []), ...rows.filter((r) => !have.has(r.doc + "|" + r.version + "|" + r.at))];
}

export function renderJoin(mustFinish) {
  if (S.user && S.profile) return go("home");
  if (mustFinish && J.step === 1) J.step = 2;
  const steps = mustFinish ? [2, 3, 4] : [1, 2, 3, 4];
  const bar = `<div class="stepper" aria-hidden="true">${steps.map((n) => `<span class="${n <= J.step ? "on" : ""}"></span>`).join("")}</div>`;
  const head = (t, sub) => `<section class="page auth">${bar}<p class="muted small" style="margin:0">Step ${steps.indexOf(J.step) + 1} of ${steps.length}</p><h1>${t}</h1>${sub ? `<p class="muted">${sub}</p>` : ""}`;
  const back = J.step > steps[0] ? `<button class="btn ghost" type="button" id="back">Back</button>` : "";
  const v = $("#view");
  if (J.step === 1) {
    v.innerHTML = head("Create your login", "One free account to hire, buy, book and list.") + `<form class="form" id="jf">
      <div class="field"><label for="em">Email</label><input id="em" type="email" autocomplete="email" required value="${esc(J.email)}"></div>
      <div class="field"><label for="pw">Password (at least 10 characters)</label><input id="pw" type="password" minlength="10" autocomplete="new-password" required>
        <div style="height:6px;border-radius:6px;background:var(--line)"><div id="pwBar" style="height:6px;border-radius:6px;width:0;background:var(--bad);transition:width .2s"></div></div><span class="hint" id="pwHint">Use a long phrase that you don't use anywhere else.</span></div>
      <div class="field"><label for="pw2">Type the password again</label><input id="pw2" type="password" autocomplete="new-password" required></div>
      <div class="err" id="jErr"></div><button class="btn primary" type="submit">Continue</button>
      <p class="muted">Already a member? <a href="#login">Log in</a></p></form></section>`;
    $("#pw").oninput = (e) => { const sc = passwordProblem(e.target.value, $("#em").value) ? Math.min(1, strength(e.target.value)) : Math.max(2, strength(e.target.value)); $("#pwBar").style.width = sc * 20 + "%"; $("#pwBar").style.background = sc >= 4 ? "var(--ok)" : sc >= 2 ? "var(--warn)" : "var(--bad)"; $("#pwHint").textContent = ["Too short or too common.", "Weak: make it longer.", "OK: longer is stronger.", "Good.", "Strong.", "Very strong."][sc]; };
    $("#jf").onsubmit = (e) => {
      e.preventDefault(); const em = $("#em").value.trim(), pw = $("#pw").value, err = $("#jErr");
      if (!/^\S+@\S+\.\S+$/.test(em)) return (err.textContent = "That email address doesn't look right.");
      const bad = passwordProblem(pw, em); if (bad) return (err.textContent = bad);
      if (pw !== $("#pw2").value) return (err.textContent = "The two passwords don't match.");
      Object.assign(J, { email: em, pw, step: 2 }); renderJoin(mustFinish);
    };
    return;
  }
  if (J.step === 2) {
    const min = legalInfo().minAge;
    v.innerHTML = head("Confirm your age", `AAT is for people aged ${min} and over.`) + `<form class="form" id="jf">
      <fieldset><legend>Date of birth</legend><div class="row2" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="field"><label for="dd">Day</label><input id="dd" inputmode="numeric" maxlength="2" placeholder="DD" autocomplete="bday-day"></div>
        <div class="field"><label for="mm">Month</label><input id="mm" inputmode="numeric" maxlength="2" placeholder="MM" autocomplete="bday-month"></div>
        <div class="field"><label for="yy">Year</label><input id="yy" inputmode="numeric" maxlength="4" placeholder="YYYY" autocomplete="bday-year"></div></div></fieldset>
      <p class="hint">We check this on your device and <b>don't store your date of birth</b>. We only record that you confirmed you're ${min} or older. Providers may need an ID check before they can receive larger payouts.</p>
      <label class="opt"><input type="checkbox" id="truth"><span>I confirm this date of birth is true. Giving a false age breaks the AAT Terms.</span></label>
      <div class="err" id="jErr"></div><div class="pills"><button class="btn primary" type="submit">Continue</button>${back}</div></form></section>`;
    $("#jf").onsubmit = (e) => {
      e.preventDefault(); const err = $("#jErr"), a = ageFrom(+$("#yy").value, +$("#mm").value, +$("#dd").value);
      if (a === null || a > 120) return (err.textContent = "Enter a real date of birth.");
      if (a < min) { J.ageOk = false; v.innerHTML = `<section class="page auth"><h1>Sorry, you can't join yet</h1><p>AAT is only for people aged ${min} and over. Nothing you entered has been saved.</p><a class="btn" href="#home">Back to AAT</a></section>`; J.step = mustFinish ? 2 : 1; return; }
      if (!$("#truth").checked) return (err.textContent = "Please confirm your date of birth is true.");
      Object.assign(J, { ageOk: true, step: 3 }); renderJoin(mustFinish);
    };
    const b = $("#back"); if (b) b.onclick = () => { J.step--; renderJoin(mustFinish); };
    return;
  }
  if (J.step === 3) {
    v.innerHTML = head("Agreements", "Please read each one. Tap a title to see the key points, or open the full version.") + `<form class="form" id="jf">
      ${AGREEMENTS.map((a) => `<div class="agree"><details><summary>${esc(a.title)}${a.required ? "" : " (optional)"}</summary><ul>${a.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></details>
        <a class="small" href="#${a.page}" target="_blank" rel="noopener">${a.required ? `Read the full ${esc(a.title)}` : "How we use your email"}</a>
        <label class="tick" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" data-a="${a.id}" ${J.agreed[a.id] ? "checked" : ""} style="width:20px;height:20px;accent-color:var(--accent);flex:none"><span>${a.required ? `I have read and agree to the ${esc(a.title)}` : "Yes, email me news and offers"}</span></label></div>`).join("")}
      <div class="err" id="jErr"></div><div class="pills"><button class="btn primary" type="submit">I agree, continue</button>${back}</div></form></section>`;
    $("#jf").onsubmit = (e) => {
      e.preventDefault(); $$("[data-a]").forEach((c) => (J.agreed[c.dataset.a] = c.checked));
      const missing = requiredAgreements().filter((a) => !J.agreed[a.id]);
      if (missing.length) return ($("#jErr").textContent = "To use AAT, please agree to: " + missing.map((a) => a.title).join(", ") + ".");
      J.step = 4; renderJoin(mustFinish);
    };
    const b = $("#back"); if (b) b.onclick = () => { $$("[data-a]").forEach((c) => (J.agreed[c.dataset.a] = c.checked)); J.step--; renderJoin(mustFinish); };
    return;
  }
  v.innerHTML = head("Your profile", "This is what other people see, apart from your mobile.") + `<form class="form" id="jf">
    ${detailFields()}
    <p class="hint"><b>Collection notice:</b> ${esc(legalInfo().companyName)} uses these details to run your account and your transactions. Your mobile and address are shared only with the other person in an accepted order. See the <a href="#privacy" target="_blank" rel="noopener">Privacy Policy</a> to access, correct or delete your data.</p>
    ${S.user ? "" : `<div id="cap"></div>`}
    <div class="err" id="jErr" role="alert"></div><div class="pills"><button class="btn primary" type="submit">${S.user ? "Finish" : "Create account"}</button>${back}</div>
    ${S.user ? `<button class="btn ghost" type="button" id="out">Log out</button>` : ""}</form></section>`;
  bindBiz();
  const cap = mountCaptcha($("#cap"));
  const out = $("#out"); if (out) out.onclick = () => S.be.logout();
  const bk = $("#back"); if (bk) bk.onclick = () => { J.step--; renderJoin(mustFinish); };
  $("#jf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"), { pub, priv } = readDetails(), err = $("#jErr");
    if (!pub.name || !pub.suburb) return (err.textContent = "Please add a display name and suburb.");
    if (priv.phone.replace(/\D/g, "").length < 8) return (err.textContent = "Please add a mobile number.");
    if (!J.ageOk || requiredAgreements().some((a) => !J.agreed[a.id])) { J.step = mustFinish ? 2 : 1; return renderJoin(mustFinish); }
    const at = Date.now();
    const privFull = { ...priv, ageVerified: true, ageMethod: "self-declared", ageVerifiedAt: at, marketing: !!J.agreed.marketing, analytics: false };
    const decisions = [...requiredAgreements().map((a) => [a.id, true]), ["marketing", !!J.agreed.marketing], ["age18", true]];
    let captchaToken = null; if (!S.user) { try { captchaToken = cap.token(); } catch (x) { return (err.textContent = x.message); } }
    busy(b, true, "Creating account…"); S.joining = true;
    try {
      const u = S.user || (await S.be.register(J.email, J.pw, { pub, priv: privFull, decisions, at }, { captchaToken }));
      if (u && u.needsConfirm) {
        S.joining = false; Object.assign(J, { step: 1, email: "", pw: "", ageOk: false, agreed: {}, marketing: false });
        v.innerHTML = `<section class="page auth"><h1>Check your email</h1><p>We sent a confirmation link to <b>${esc(u.email)}</b>. Open it on this device, then log in. Your profile and agreements are saved and appear when you first log in.</p><p class="muted">No email after a few minutes? Check spam, or <a href="#join">try again</a>.</p><a class="btn primary" href="#login">Go to log in</a></section>`;
        return;
      }
      const prof = { ...pub, createdAt: at };
      await S.be.set("profiles/" + u.uid, prof);
      await S.be.set("private/" + u.uid, { ...privFull, email: u.email, addresses: [] }, true);
      await saveConsents(consentRows(u.uid, decisions, "signup", at));
      S.profile = prof; S.priv = { ...privFull, email: u.email, addresses: [] };
      Object.assign(J, { step: 1, email: "", pw: "", ageOk: false, agreed: {} });
      toast(`Welcome to AAT, ${pub.name}!`);
      setTimeout(() => { S.joining = false; const to = S.after || "home"; S.after = null; go(to); }, 300);
    } catch (x) { S.joining = false; err.textContent = x.message; cap.reset(); busy(b, false); }
  };
}

/* ---------------- re-accept changed terms ---------------- */
export function renderReaccept(missing) {
  $("#view").innerHTML = `<section class="page auth"><h1>We've updated our terms</h1>
    <p class="muted">Please read and accept the new version (${esc(legalInfo().termsVersion)}) to keep using AAT.</p>
    <form class="form" id="rf">${missing.map((a) => `<div class="agree"><details open><summary>${esc(a.title)}</summary><ul>${a.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></details>
      <a class="small" href="#${a.page}" target="_blank" rel="noopener">Read the full ${esc(a.title)}</a>
      <label class="tick" style="display:flex;gap:8px"><input type="checkbox" data-a="${a.id}" style="width:20px;height:20px;accent-color:var(--accent)"> I have read and agree to the ${esc(a.title)}</label></div>`).join("")}
      <div class="err" id="rErr"></div><div class="pills"><button class="btn primary" type="submit">Accept and continue</button><button class="btn ghost" type="button" id="out">Log out instead</button></div></form></section>`;
  $("#out").onclick = () => S.be.logout();
  $("#rf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]");
    if ($$("[data-a]").some((c) => !c.checked)) return ($("#rErr").textContent = "Please tick each agreement to continue.");
    busy(b, true);
    try { await saveConsents(consentRows(S.user.uid, missing.map((a) => [a.id, true]), "reaccept")); toast("Thanks. You're up to date."); window.dispatchEvent(new Event("aat:route")); }
    catch (x) { $("#rErr").textContent = x.message; busy(b, false); }
  };
}

/* ---------------- first-login welcome ---------------- */
export function welcomeTour(openModal, closeModal) {
  const slides = [
    ["Welcome to AAT", "Buy it or hire it (tools, gear or someone to do the job), from people nearby. Every listing has a price, and fees are always shown before you pay."],
    ["Stay safe", "Keep payments inside AAT. Meet in public where you can. Record condition at handover. Use Report a problem if anything goes wrong."],
    ["Your privacy", "AAT never records your screen or keystrokes and uses no ad trackers. Download or delete your data any time in Profile › Settings."],
  ];
  let i = 0;
  const draw = () => {
    openModal(`<div class="info" style="max-width:520px;gap:16px"><span class="muted small">${i + 1} of ${slides.length}</span><h2>${slides[i][0]}</h2><p style="margin:0">${slides[i][1]}</p>
      <div class="pills"><button class="btn primary" id="tNext">${i < slides.length - 1 ? "Next" : "Start exploring"}</button>${i ? `<button class="btn ghost" id="tBack">Back</button>` : ""}</div></div>`);
    $("#tNext").onclick = () => { if (i < slides.length - 1) { i++; draw(); } else done(); };
    const tb = $("#tBack"); if (tb) tb.onclick = () => { i--; draw(); };
  };
  const done = async () => { closeModal(); try { S.priv = { ...(S.priv || {}), onboardedAt: Date.now() }; await S.be.set("private/" + S.user.uid, { onboardedAt: S.priv.onboardedAt }, true); } catch {} };
  S.onModalClose = () => { if (!S.priv?.onboardedAt) done(); };
  draw();
}

/* ---------------- account on hold / banned ---------------- */
export function holdText() {
  const s = S.suspension || {};
  if (s.auto === "hold" && s.until) return `Your account is on hold until ${dateStr(s.until)} because of low seller ratings. You can't list, sell or order until then. ${s.reason ? "(" + s.reason + ")" : ""} If you think this is wrong, contact ${legalInfo().supportEmail}.`;
  if (s.auto === "security") return `Your account is temporarily locked for a security check${s.until ? " until " + dateStr(s.until) : ""}, and you were signed out of other devices.${s.reason ? " Reason: " + s.reason + "." : ""} If this wasn't you or you think it's a mistake, contact ${legalInfo().supportEmail}.`;
  if (s.auto === "ban") return `Your account is banned after repeated holds for low seller ratings. Contact ${legalInfo().supportEmail} if you think this is wrong.`;
  return `Your account is suspended${s.until ? " until " + dateStr(s.until) : ""}. You can't list, sell or order until AAT support reviews it.${s.reason ? " Reason: " + s.reason : ""}`;
}

/* ---------------- profile ---------------- */
export function renderProfile() {
  if (S.mode !== "seller" && (tab === "listings" || tab === "earnings")) tab = "details";
  const r = ratingFor(S.user.uid), rb = buyerRatingFor(S.user.uid);
  $("#view").innerHTML = `<section class="page">
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:-8px"><a class="btn small" href="#dashboard">My dashboard</a><button class="btn small" type="button" id="topLogout">Log out</button></div>
    <div class="who" style="background:none;padding:0;margin-bottom:6px"><span class="avatar" style="width:64px;height:64px;font-size:26px">${initial(S.profile.name)}</span>
      <div><h1 style="margin:0">${esc(S.profile.name)}</h1><div class="meta"><span class="muted">As seller</span>${stars(r.avg, r.count)}<span class="muted">As buyer</span>${stars(rb.avg, rb.count)}<span>${esc(myProfile().suburb || "")}</span>${S.profile.isBusiness ? `<span class="pill">Business${S.profile.businessName ? ": " + esc(S.profile.businessName) : ""}</span>` : ""}<span>Member since ${esc(dateStr(S.profile.createdAt))}</span></div></div></div>
    ${badgesHtml(S.profile, { since: false })}
    ${S.suspended ? `<p class="err">${esc(holdText())}</p>` : ""}
    <div class="tabs" role="tablist" id="ptabs">${[["details", "Details"], ...(S.mode === "seller" ? [["listings", "My listings"], ["earnings", "Earnings"]] : []), ["history", "History"], ["reviews", "Reviews"], ["settings", "Settings"]]
      .map(([k, t]) => `<button class="tab" role="tab" data-t="${k}" aria-selected="${tab === k}">${t}</button>`).join("")}</div>
    <div id="ptab"></div></section>`;
  $("#topLogout").onclick = async () => { await S.be.logout(); toast("Logged out"); go("home"); };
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
      <form class="form" id="pf">${detailFields(myProfile(), S.priv || {})}<div class="err" id="pErr"></div><button class="btn primary" type="submit">Save details</button></form>
      <div class="form">
        <fieldset><legend>Verification</legend>
          <div class="facts" style="display:grid"><span>${v ? "✓ Email verified" : "Email not verified yet"}</span>
          ${!v && S.be.mode === "live" ? `<button class="btn small" id="verify" type="button">Resend verification email</button>` : ""}
          <span>${S.priv?.phone ? "✓ Mobile added" : "No mobile yet"} <span class="muted small">(SMS check before launch)</span></span>
          </div></fieldset>
        ${trustSectionHtml()}
        <fieldset><legend>Saved addresses</legend><div id="addrList" class="list"></div>
          <form id="addrForm" style="display:flex;gap:8px"><input id="newAddr" class="locbtn" style="flex:1;border-radius:12px" placeholder="Street, suburb, postcode" aria-label="New address"><button class="btn">Add</button></form>
          <span class="hint">Private. Used for deliveries and services at your place.</span></fieldset>
      </div></div>`;
    bindBiz(); bindTrustSection();
    const ver = $("#verify"); if (ver) ver.onclick = async () => { try { await S.be.sendVerification(S.user.email); toast("Verification email sent"); } catch (x) { toast(x.message); } };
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
      try { await S.be.set("private/" + uid, priv, true); S.priv = { ...(S.priv || {}), ...priv }; await publishProfile(pub); toast("Details saved"); }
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
          <span class="st ${l.status === "active" ? "completed" : l.status === "removed" ? "cancelled" : "requested"}">${{ active: "Live", removed: "Removed by AAT", review: "Waiting for AAT review", paused: "Paused" }[l.status] || "Paused"}</span></div>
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
    const p = S.priv || {};
    box.innerHTML = `<div class="form">
      <fieldset><legend>Account</legend><p style="margin:0">${esc(S.user.email)}</p><div class="pills"><button class="btn" id="logout">Log out</button></div></fieldset>
      ${securitySettingsHtml()}
      <fieldset><legend>Privacy</legend>
        <label class="opt"><input type="checkbox" id="cMarketing" ${p.marketing ? "checked" : ""}><span><b>Email me news and offers</b><br><span class="muted small">Optional. Order and safety emails are always sent.</span></span></label>
        <label class="opt"><input type="checkbox" id="cAnalytics" ${p.analytics ? "checked" : ""}><span><b>Link my searches to my account</b><br><span class="muted small">Helps AAT see what's missing near you. Off means searches are logged anonymously.</span></span></label>
        <p class="hint">AAT never records your screen or keystrokes and uses no advertising trackers. <a href="#privacy">Privacy Policy</a> · <a href="#cookies">Storage and tracking</a></p>
        <div class="pills"><button class="btn" id="export">Download my data</button><button class="btn danger" id="delete">Delete my account</button></div>
        <div id="privMsg" class="hint"></div></fieldset>
      <fieldset id="sellF"><legend>Seller account</legend>
        <label class="switch"><input type="checkbox" role="switch" id="sellerSw" ${isSeller() ? "checked" : ""}><span class="slider" aria-hidden="true"></span>
          <span><b>${isSeller() ? "On: you can sell, hire out and offer services" : "Off: you're buying only"}</b><br><span class="muted small">${isSeller() ? "Switching off pauses your listings. Your ratings and history are kept." : "Switch on to set up your seller profile and start listing."}</span></span></label>
        ${isSeller() ? `<button class="btn small" type="button" id="sellerEdit">Update seller profile</button>` : ""}</fieldset>
      <fieldset id="seeF"><legend>What other members see</legend>
        <p class="small" style="margin:0">Your display name always shows on your listings, reviews and chats. It can be a first name or nickname. Hidden details are taken off your public profile and kept private.</p>
        <label class="opt"><input type="radio" name="vis" value="public" ${profilePrivacy().visibility !== "contacts" ? "checked" : ""}><span><b>Everyone can see my profile</b></span></label>
        <label class="opt"><input type="radio" name="vis" value="contacts" ${profilePrivacy().visibility === "contacts" ? "checked" : ""}><span><b>Only people I'm chatting or dealing with</b><br><span class="muted small">Others see only your display name and ratings on your listings.</span></span></label>
        <div class="small" style="margin-top:6px"><b>Show on my profile:</b></div>
        ${[["area", "Suburb and postcode"], ["bio", "About me and website"], ["business", "Business name"], ["credentials", "Seller details (ABN, licence, insurance)"]].map(([k, t]) => `<label class="opt small"><input type="checkbox" data-show="${k}" ${profilePrivacy().hide[k] ? "" : "checked"}><span>${t}</span></label>`).join("")}
        <p class="hint">Listings still show a suburb so buyers know roughly where an item is. Your street address is never public. Ratings and reviews always stay visible so members can trust each other.</p>
        <button class="btn small" type="button" id="seeSave">Save</button></fieldset>
      <fieldset><legend>Contact sharing</legend>
        <p class="small" style="margin:0">In chats and orders, contact details can only be swapped when you and the other person have both passed AAT's checks (email confirmed, mobile added, 18+, terms accepted, not on hold). You choose what to share each time. These are ticked by default:</p>
        <div class="pills" id="sharePrefs">${[["phone", "Mobile"], ["email", "Email"], ["address", "Address"]].map(([k, t]) => `<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" value="${k}" ${((p.sharePrefs || ["phone"]).includes(k)) ? "checked" : ""}>${t}</label>`).join("")}</div></fieldset>
      <fieldset><legend>Blocked people</legend><div id="blockedList" class="small"></div></fieldset>
      <fieldset><legend>Your agreements</legend><div id="consentList" class="small"></div></fieldset>
      <fieldset><legend>Payment methods</legend><p class="muted" style="margin:0">Simulated in this test version. Card payments through Stripe come before launch.</p></fieldset>
      <fieldset><legend>Support</legend><p class="muted" style="margin:0">Problem with an order? Open it in Activity and press <b>Report a problem</b>. Privacy questions: ${esc(legalInfo().privacyEmail)}.</p></fieldset></div>`;
    const cs = [...(S.consents || [])].sort((a, b) => b.at - a.at);
    $("#consentList").innerHTML = cs.length ? cs.slice(0, 12).map((c) => `<div>${c.accepted ? "✓" : "✗"} ${esc(c.doc)} · version ${esc(c.version)} · ${esc(dateStr(c.at))} <span class="muted">(${esc(c.method)})</span></div>`).join("") : `<span class="muted">No records yet.</span>`;
    const drawBlocked = () => {
      const bl = (S.priv && S.priv.blocked) || [];
      const nm = (S.priv && S.priv.blockedNames) || {};
      $("#blockedList").innerHTML = bl.length ? bl.map((id) => { const l = S.listings.find((x) => x.providerId === id); return `<div class="pills" style="justify-content:space-between;align-items:center"><span>${esc(nm[id] || (l ? l.providerName : "A member"))}</span><button class="btn small" data-unblock="${esc(id)}">Unblock</button></div>`; }).join("") : `<span class="muted">Nobody blocked. You can block someone from a listing, a chat or an order.</span>`;
    };
    drawBlocked();
    $("#sharePrefs").onchange = async () => {
      const list = $$("#sharePrefs input:checked").map((x) => x.value);
      try { await S.be.set("private/" + uid, { sharePrefs: list }, true); S.priv = { ...(S.priv || {}), sharePrefs: list }; toast("Saved"); } catch (x) { toast(x.message); }
    };
    $("#blockedList").onclick = async (e) => {
      const b = e.target.closest("[data-unblock]"); if (!b) return;
      try { await setBlocked(b.dataset.unblock, "", false); drawBlocked(); toast("Unblocked"); } catch (x) { toast(x.message); }
    };
    const toggle = (id, key, doc) => ($(id).onchange = async (e) => {
      const on = e.target.checked;
      try { await S.be.set("private/" + uid, { [key]: on }, true); S.priv = { ...(S.priv || {}), [key]: on }; await saveConsents(consentRows(uid, [[doc, on]], "settings")); toast(on ? "Turned on" : "Turned off"); }
      catch (x) { toast(x.message); e.target.checked = !on; }
    });
    $("#sellerSw").onchange = async (e) => {
      if (e.target.checked) { e.target.checked = false; sellerSetup("sell"); }
      else { const done = await sellerOff(); if (!done) e.target.checked = true; else window.dispatchEvent(new Event("aat:route")); }
    };
    const se = $("#sellerEdit"); if (se) se.onclick = () => sellerSetup("profile");
    $("#seeSave").onclick = async (e) => {
      const hide = {}; $$("#seeF [data-show]").forEach((x) => { if (!x.checked) hide[x.dataset.show] = true; });
      const pp = { visibility: ($("#seeF input[name=vis]:checked") || {}).value === "contacts" ? "contacts" : "public", hide };
      busy(e.target, true);
      try { await publishProfile({}, pp); toast("Saved: your public profile is updated"); } catch (x) { toast(x.message); }
      busy(e.target, false);
    };
    toggle("#cMarketing", "marketing", "marketing"); toggle("#cAnalytics", "analytics", "analytics");
    $("#export").onclick = exportMyData;
    $("#delete").onclick = deleteMyAccount;
    $("#logout").onclick = async () => { await S.be.logout(); toast("Logged out"); go("home"); };
    bindSecuritySettings();
  }
}

/* ---------------- GDPR / APP tools ---------------- */
const once = (coll, where) => new Promise((res) => { let off = null; off = S.be.listen(coll, where, (rows) => { res(rows); setTimeout(() => off && off(), 0); }, () => res([])); });
async function exportMyData() {
  const msg = $("#privMsg"); msg.textContent = "Collecting your data…";
  try {
    const uid = S.user.uid;
    const messages = {};
    for (const o of S.orders) messages[o.id] = await once(`orders/${o.id}/messages`, []);
    const data = {
      exportedAt: new Date().toISOString(), service: "AAT (Anything Anywhere Anytime)", account: { id: uid, email: S.user.email },
      profile: S.profile, privateDetails: S.priv, consents: S.consents || [],
      listings: S.listings.filter((l) => l.providerId === uid),
      orders: S.orders, messages,
      reviewsWritten: S.reviews.filter((r) => r.reviewerId === uid), reviewsReceived: S.reviews.filter((r) => r.revieweeId === uid),
      note: "Photos are included inside listings as image data. Payment records are held by the payment provider once live payments start.",
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `aat-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg.textContent = "Downloaded. The file contains everything AAT holds about you in this app.";
  } catch (x) { msg.textContent = x.message; }
}
async function deleteMyAccount() {
  const msg = $("#privMsg");
  const open = S.orders.filter((o) => ["requested", "accepted", "handedover"].includes(o.status));
  if (open.length) return (msg.textContent = `You have ${open.length} open order${open.length > 1 ? "s" : ""}. Finish or cancel ${open.length > 1 ? "them" : "it"} first, then delete your account.`);
  const typed = prompt("This permanently deletes your account, profile, private details and listings. Completed orders are kept for 7 years for tax, with your name removed. Type DELETE to confirm.");
  if ((typed || "").trim().toUpperCase() !== "DELETE") return (msg.textContent = "Not deleted.");
  if (!S.be.deleteAccount) return (msg.textContent = `Account deletion runs on the server in the Supabase setup. Please email ${legalInfo().privacyEmail} and we'll delete your account within 30 days.`);
  msg.textContent = "Deleting…";
  try { await S.be.deleteAccount(S.user.uid); toast("Your account has been deleted."); go("home"); }
  catch (x) { msg.textContent = x.message; }
}

/* ---------------- one-click unsubscribe (link used in marketing emails: https://your-site/#unsubscribe) ---------------- */
export async function renderUnsubscribe() {
  const v = $("#view");
  if (!S.user) {
    S.after = "unsubscribe";
    v.innerHTML = `<section class="page auth"><h1>Unsubscribe</h1><p>Log in and you'll be unsubscribed from AAT news and offers straight away. Order and safety emails still arrive, because they're part of using AAT.</p>
      <p class="muted">Can't log in? Email ${esc(legalInfo().privacyEmail)} with the subject "Unsubscribe" and we'll remove you within 5 working days.</p><a class="btn primary" href="#login">Log in to unsubscribe</a></section>`;
    return;
  }
  v.innerHTML = `<section class="page auth"><h1>Unsubscribing…</h1></section>`;
  try {
    if (S.priv?.marketing !== false) {
      await S.be.set("private/" + S.user.uid, { marketing: false }, true);
      S.priv = { ...(S.priv || {}), marketing: false };
      await saveConsents(consentRows(S.user.uid, [["marketing", false]], "unsubscribe"));
    }
    v.innerHTML = `<section class="page auth"><h1>You're unsubscribed</h1><p>You won't get AAT news and offers any more. You'll still get emails about your orders and your account.</p>
      <p class="muted">Changed your mind? Turn it back on in Profile › Settings › Privacy.</p><a class="btn" href="#home">Back to AAT</a></section>`;
  } catch (x) { v.innerHTML = `<section class="page auth"><h1>Something went wrong</h1><p class="err">${esc(x.message)}</p><p>Email ${esc(legalInfo().privacyEmail)} and we'll unsubscribe you.</p></section>`; }
}
