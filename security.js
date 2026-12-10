// AAT sign-up and login security: password rules, slow-down after failed logins,
// CAPTCHA (Cloudflare Turnstile, optional), two-step sign-in (authenticator app),
// password change and reset, and "log out of all devices".
import { cfg, S, $, esc, img, toast, busy, openModal, closeModal } from "./core.js";

/* ---------- password rules (checked in the app; Supabase checks length again on its server) ---------- */
const COMMON = ["password", "passw0rd", "p@ssw0rd", "p@ssword", "qwerty", "qwertyuiop", "asdfgh", "asdfghjkl", "zxcvbnm", "iloveyou", "letmein", "welcome",
  "admin", "administrator", "abc123", "football", "monkey", "dragon", "sunshine", "princess", "baseball", "master", "superman", "batman", "trustno1",
  "starwars", "whatever", "freedom", "shadow", "michael", "jennifer", "charlie", "liverpool", "chelsea", "arsenal", "manchester", "australia",
  "sydney", "melbourne", "brisbane", "perth", "adelaide", "changeme", "secret", "computer", "internet", "samsung", "iphone", "google", "facebook",
  "default", "login", "hello", "summer", "winter", "spring", "autumn", "flower", "cricket", "footy", "kangaroo", "aat", "anythinganywhereanytime"];
const SEQS = ["0123456789", "1234567890", "9876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];

// Returns a message saying what's wrong, or "" if the password is acceptable.
export function passwordProblem(pw, email = "") {
  if (!pw || pw.length < 10) return "Use at least 10 characters. A short sentence works well, e.g. \"green bike on tuesday\".";
  if (new TextEncoder().encode(pw).length > 72) return "That password is too long. Use 72 characters or fewer.";
  const low = pw.toLowerCase(), core = low.replace(/[^a-z]/g, "");
  if (/^(.)\1+$/.test(pw)) return "Don't repeat one character.";
  if (SEQS.some((s) => s.includes(low) || low.includes(s.slice(0, 8)))) return "Avoid keyboard or number runs like 12345678 or qwerty.";
  if (COMMON.includes(core) || COMMON.some((c) => c.length >= 5 && low.startsWith(c) && /^[^a-z]*$/.test(low.slice(c.length)))) return "That password is too common. Choose something less guessable.";
  const name = (email.split("@")[0] || "").toLowerCase();
  if (name.length >= 4 && low.includes(name)) return "Don't use your email name in your password.";
  return "";
}

/* ---------- slow-down after failed logins (this device). Supabase also limits attempts on its server. ---------- */
const LT = "aat.loginTries";
const tries = () => { try { return JSON.parse(localStorage.getItem(LT)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
export const loginWait = () => Math.max(0, Math.ceil((tries().until - Date.now()) / 1000));
export function loginFailed() {
  const t = tries(); t.n++;
  if (t.n >= 5) t.until = Date.now() + Math.min(15 * 60, 30 * 2 ** (t.n - 5)) * 1000;
  try { localStorage.setItem(LT, JSON.stringify(t)); } catch {}
}
export function loginOk() { try { localStorage.removeItem(LT); } catch {} }
export const waitText = (s) => `Too many tries. Please wait ${s >= 60 ? Math.ceil(s / 60) + " min" : s + " s"} and try again.`;

/* ---------- CAPTCHA: Cloudflare Turnstile, only when config.captcha.siteKey is set and Supabase is connected ---------- */
let tsReady = null;
export const captchaOn = () => !!(cfg.captcha && cfg.captcha.siteKey && S.be && S.be.mode === "live");
function loadTurnstile() {
  if (!tsReady) tsReady = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true; s.referrerPolicy = "no-referrer";
    s.onload = () => res(window.turnstile); s.onerror = () => { tsReady = null; rej(new Error("The robot check couldn't load. Check your connection and refresh.")); };
    document.head.appendChild(s);
  });
  return tsReady;
}
// Puts the check into el. Returns { token(), reset() }. With CAPTCHA off it does nothing.
export function mountCaptcha(el) {
  let tok = null, id = null;
  if (!el) return { token: () => null, reset() {} };
  if (!captchaOn()) { el.remove(); return { token: () => null, reset() {} }; }
  el.innerHTML = `<span class="muted small">Loading a quick robot check…</span>`;
  loadTurnstile().then((ts) => {
    el.innerHTML = "";
    id = ts.render(el, { sitekey: cfg.captcha.siteKey, appearance: "interaction-only", callback: (t) => (tok = t), "expired-callback": () => (tok = null), "error-callback": () => (tok = null) });
  }).catch((e) => (el.textContent = e.message));
  return {
    token() { if (!tok) throw new Error("Please complete the robot check, then try again."); return tok; },
    reset() { tok = null; try { if (id !== null) window.turnstile.reset(id); } catch {} },
  };
}

/* ---------- two-step sign-in: the code screen after password login ---------- */
export function renderMfaCode() {
  $("#view").innerHTML = `<section class="page auth"><h1>Enter your code</h1>
    <p class="muted">Two-step sign-in is on for ${esc(S.user ? S.user.email : "this account")}. Open your authenticator app and type the 6-digit code for AAT.</p>
    <form class="form" id="mf">
      <div class="field"><label for="code">6-digit code</label><input id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></div>
      <div class="err" id="mErr"></div>
      <button class="btn primary" type="submit">Continue</button>
      <button class="btn ghost" type="button" id="mOut">Use a different account</button>
      <p class="hint">Lost your phone? Email ${esc((cfg.legal || {}).supportEmail || "support")} from your account's email address. For your safety we check who you are before turning two-step sign-in off.</p></form></section>`;
  $("#code").focus();
  $("#mOut").onclick = () => S.be.logout();
  $("#mf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]");
    const w = loginWait(); if (w) return ($("#mErr").textContent = waitText(w));
    busy(b, true, "Checking…");
    try { await S.be.mfaCode($("#code").value); loginOk(); window.dispatchEvent(new Event("aat:mfa-done")); }
    catch (x) { loginFailed(); $("#mErr").textContent = /invalid|expired/i.test(x.message) ? "That code didn't work. Check your phone's time is correct and use the newest code." : x.message; busy(b, false); }
  };
}

/* ---------- Settings › Security ---------- */
export function securitySettingsHtml() {
  return `<fieldset><legend>Sign-in and security</legend>
    <div id="mfaBox" class="small muted">Checking two-step sign-in…</div>
    <div class="pills"><button class="btn" id="chPw" type="button">Change password</button><button class="btn" id="outAll" type="button">Log out of all devices</button></div>
    <p class="hint">AAT never stores your password. It's scrambled (hashed) by our sign-in provider, and staff can't see it.</p></fieldset>`;
}
export async function bindSecuritySettings() {
  $("#chPw").onclick = changePasswordForm;
  $("#outAll").onclick = async () => {
    if (!confirm("Log out of AAT on every phone and computer, including this one?")) return;
    try { await (S.be.logoutEverywhere || S.be.logout)(); toast("Logged out everywhere"); location.hash = "#login"; } catch (x) { toast(x.message); }
  };
  drawMfa();
}
async function drawMfa() {
  const box = $("#mfaBox"); if (!box) return;
  if (!S.be.mfaState) { box.innerHTML = `Two-step sign-in (authenticator app) works once AAT is connected to Supabase.`; return; }
  try {
    const st = await S.be.mfaState(); if (!$("#mfaBox")) return;
    if (st.factors.length) {
      box.innerHTML = `<p style="margin:0 0 6px"><b style="color:var(--ink)">✓ Two-step sign-in is on.</b> You'll enter a code from your authenticator app when you log in.</p>
        <button class="btn small" id="mfaOff" type="button">Turn off two-step sign-in</button>`;
      $("#mfaOff").onclick = async () => {
        if (!confirm("Turn off two-step sign-in? Your account will only be protected by your password.")) return;
        try { await S.be.mfaDisable(st.factors[0].id); toast("Two-step sign-in is off"); drawMfa(); } catch (x) { toast(x.message); }
      };
    } else {
      box.innerHTML = `<p style="margin:0 0 6px">Add a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password and others) to every login. ${S.isAdminEmail ? "<b>Required for admin.</b>" : "Recommended."}</p>
        <button class="btn small primary" id="mfaOn" type="button">Turn on two-step sign-in</button>`;
      $("#mfaOn").onclick = enrolForm;
    }
  } catch (x) { box.textContent = x.message; }
}
async function enrolForm() {
  let en;
  try { en = await S.be.mfaEnroll(); } catch (x) { return toast(x.message); }
  openModal(`<div class="info" style="max-width:480px"><h2>Turn on two-step sign-in</h2>
    <ol class="small"><li>Open your authenticator app and add an account.</li><li>Scan this code, or type the key below.</li><li>Enter the 6-digit code the app shows.</li></ol>
    <div style="display:grid;place-items:center;margin:8px 0">${img(en.qr) ? `<img src="${img(en.qr)}" alt="QR code for your authenticator app" width="180" height="180" style="background:#fff;padding:8px;border-radius:12px">` : ""}</div>
    <p class="small">Key: <code style="user-select:all;word-break:break-all">${esc(en.secret)}</code></p>
    <form class="form" id="enf"><div class="field"><label for="ecode">6-digit code</label><input id="ecode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></div>
      <div class="err" id="eErr"></div><button class="btn primary" type="submit">Turn on</button></form></div>`);
  $("#enf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"); busy(b, true, "Checking…");
    try { await S.be.mfaVerify(en.factorId, $("#ecode").value); closeModal(); toast("Two-step sign-in is on"); drawMfa(); }
    catch (x) { $("#eErr").textContent = /invalid|expired/i.test(x.message) ? "That code didn't work. Use the newest code from the app." : x.message; busy(b, false); }
  };
}

/* ---------- change password (Settings) and set a new one (email reset link) ---------- */
function pwFields(title, note) {
  return `<div class="info" style="max-width:480px"><h2>${esc(title)}</h2>${note ? `<p class="muted small">${esc(note)}</p>` : ""}
    <form class="form" id="npf">
      <div class="field"><label for="np1">New password (at least 10 characters)</label><input id="np1" type="password" autocomplete="new-password" required></div>
      <div class="field"><label for="np2">Type it again</label><input id="np2" type="password" autocomplete="new-password" required></div>
      <div class="field hide" id="ncF"><label for="ncode">Code from the email we just sent you</label><input id="ncode" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></div>
      <div class="err" id="nErr"></div><button class="btn primary" type="submit">Save new password</button></form></div>`;
}
export function changePasswordForm(recovery) {
  if (!S.be.changePassword) return toast("Password changes work once AAT is connected to Supabase.");
  openModal(pwFields(recovery === true ? "Choose a new password" : "Change password", recovery === true ? "You opened a password reset link. Choose a new password for your account." : ""));
  let needsCode = false;
  $("#npf").onsubmit = async (e) => {
    e.preventDefault(); const b = e.target.querySelector("[type=submit]"), err = $("#nErr"), pw = $("#np1").value;
    const bad = passwordProblem(pw, S.user ? S.user.email : ""); if (bad) return (err.textContent = bad);
    if (pw !== $("#np2").value) return (err.textContent = "The two passwords don't match.");
    busy(b, true, "Saving…");
    try {
      if (needsCode) { await S.be.changePasswordWithCode(pw, $("#ncode").value); }
      else {
        const r = await S.be.changePassword(pw);
        if (r && r.needsCode) { needsCode = true; $("#ncF").classList.remove("hide"); err.textContent = "For your safety, enter the code we just emailed you."; busy(b, false); return; }
      }
      closeModal(); toast("Password changed. Other devices stay logged in until you use \"Log out of all devices\".");
    } catch (x) { err.textContent = x.message; busy(b, false); }
  };
}
