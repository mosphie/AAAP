// Data layer with interchangeable backends and one API:
//   get(path)  set(path, data, merge)  update(path, data)  add(collection, data)  del(path)
//   listen(collection, [[field,"==",value]], onRows, onError)  transact(async t => { t.get / t.set / t.update })
//   auth: onAuth, register, login, logout, resetPassword, sendVerification
// DEMO mode keeps everything in this browser. LIVE mode uses Supabase (recommended) or Firebase.

import { passwordProblem } from "./security.js";
import { reportSlowCall } from "./monitor.js";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const parentOf = (path) => path.split("/").slice(0, -1).join("/");
const match = (row, where) => (where || []).every(([f, op, v]) => (op === "==" ? row[f] === v : op === "in" ? v.includes(row[f]) : true));

/* ============================== DEMO ============================== */
export function createLocalStore() {
  const KEY = "aat.v1.docs", AUTH = "aat.v1.auth", SESSION = "aat.v1.session";
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); }
    catch { throw new Error("This browser's storage is full. Delete a listing or use fewer photos (demo mode only)."); }
  };
  const docs = () => read(KEY, {});
  const subs = new Set(), authSubs = new Set();
  const notify = () => subs.forEach((f) => f());
  window.addEventListener("storage", (e) => { if (e.key === KEY) notify(); if (e.key === SESSION) authSubs.forEach((f) => f()); });

  async function hash(t) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  const me = () => {
    const uid = read(SESSION, null); if (!uid) return null;
    const u = Object.values(read(AUTH, {})).find((x) => x.uid === uid);
    return u ? { uid: u.uid, email: u.email, verified: false } : null;
  };
  const api = {
    mode: "demo",
    onAuth(cb) { const f = () => cb(me()); authSubs.add(f); f(); return () => authSubs.delete(f); },
    async register(email, password) {
      email = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("That email address doesn't look right.");
      const bad = passwordProblem(password, email); if (bad) throw new Error(bad);
      const users = read(AUTH, {});
      if (users[email]) throw new Error("An account with this email already exists. Log in instead.");
      const uid = newId(); users[email] = { uid, email, hash: await hash(email + "|" + password) };
      write(AUTH, users); write(SESSION, uid); authSubs.forEach((f) => f());
      return { uid, email, verified: false };
    },
    async login(email, password) {
      email = email.trim().toLowerCase();
      const u = read(AUTH, {})[email];
      if (!u || u.hash !== (await hash(email + "|" + password))) throw new Error("Email or password is incorrect.");
      write(SESSION, u.uid); authSubs.forEach((f) => f());
    },
    async logout() { localStorage.removeItem(SESSION); authSubs.forEach((f) => f()); },
    async logoutEverywhere() { return api.logout(); },
    // Monitoring in demo mode: kept in this browser only.
    logMetric(kind, value, label) { (window.__aatMetrics = window.__aatMetrics || []).push({ kind, value, label, at: Date.now() }); },
    async adminWatch() {
      const m = window.__aatMetrics || [], since = (ms) => m.filter((x) => Date.now() - x.at < ms);
      return { demo: true, at: new Date().toISOString(), live: { visits_15m: since(9e5).filter((x) => x.kind === "load").length, visits_1h: since(36e5).filter((x) => x.kind === "load").length,
        errors_1h: since(36e5).filter((x) => x.kind === "error").length, signins_1h: null, signups_today: null, chats_today: Object.keys(docs()).filter((k) => k.startsWith("enquiries/")).length, messages_1h: null, security_24h: 0 }, signals: [], locked: [], feed: [] };
    },
    async securityReport() {
      const m = window.__aatMetrics || [], loads = m.filter((x) => x.kind === "load");
      return { demo: true, generated_at: new Date().toISOString(), status: "warning",
        checks: [{ id: "demo", label: "Connected to Supabase", status: "warning", detail: "Demo mode: data is only in this browser. Connect Supabase (README Part 2) for real security monitoring." }],
        signals: [], events: [],
        performance: { loads_24h: loads.length, avg_load_ms: loads.length ? Math.round(loads.reduce((t, x) => t + x.value, 0) / loads.length) : null, p95_load_ms: null,
          slow_calls_24h: m.filter((x) => x.kind === "slow_call").length, top_errors: m.filter((x) => x.kind === "error").slice(-8).map((x) => ({ label: x.label, count: 1 })), top_slow: [], slow_queries: [], tables: [], db_size_mb: null } };
    },
    async changePassword(pw) {
      const u = me(); if (!u) throw new Error("Log in first.");
      const bad = passwordProblem(pw, u.email); if (bad) throw new Error(bad);
      const users = read(AUTH, {}); users[u.email].hash = await hash(u.email + "|" + pw); write(AUTH, users); return { done: true };
    },
    async resetPassword() { throw new Error("Password reset works in live mode. In demo mode, create a new account."); },
    async sendVerification() { throw new Error("Email verification works in live mode only."); },
    async refreshUser() { return me(); },

    async get(path) { const d = docs()[path]; return d ? { id: path.split("/").pop(), ...d } : null; },
    async set(path, data, merge) { const all = docs(); all[path] = merge ? { ...(all[path] || {}), ...data } : { ...data }; write(KEY, all); notify(); },
    async update(path, data) { const all = docs(); if (!all[path]) throw new Error("That record no longer exists."); all[path] = { ...all[path], ...data }; write(KEY, all); notify(); },
    async add(coll, data) { const id = newId(); await api.set(coll + "/" + id, data); return id; },
    async del(path) { const all = docs(); delete all[path]; write(KEY, all); notify(); },
    newId: (coll) => coll + "/" + newId(),
    listen(coll, where, cb) {
      const f = () => {
        const all = docs(), rows = [];
        for (const [p, d] of Object.entries(all)) if (parentOf(p) === coll && match(d, where)) rows.push({ id: p.split("/").pop(), ...d });
        cb(rows);
      };
      subs.add(f); f(); return () => subs.delete(f);
    },
    async transact(fn) {
      const t = { get: api.get, set: (p, d) => api.set(p, d), update: (p, d) => api.update(p, d) };
      return fn(t);
    },
    // ---- Contact sharing (demo): same rule: only when both people pass the checks ----
    async threadContacts(thread) {
      const u = me(), all = docs(), [k, id] = [thread.slice(0, 3), thread.slice(4)];
      const d = all[(k === "enq" ? "enquiries/" : "orders/") + id]; if (!d) throw new Error("Not found.");
      const ids = k === "enq" ? [d.buyerId, d.sellerId] : [d.consumerId, d.providerId];
      if (!ids.includes(u?.uid)) throw new Error("Not allowed.");
      const other = ids.find((x) => x !== u.uid);
      const checks = (uid) => {
        const pv = all["private/" + uid] || {}, cs = Object.values(all).filter((c) => c.userId === uid && c.doc);
        const ok = (doc) => { const c = cs.filter((x) => x.doc === doc).sort((a, b) => b.at - a.at)[0]; return !!c && c.accepted; };
        const sus = all["suspensions/" + uid];
        return { email: true, mobile: String(pv.phone || "").replace(/\D/g, "").length >= 8, age: !!pv.ageVerified, terms: ok("terms") && ok("privacy") && ok("community"), active: !(sus && (!sus.until || sus.until > Date.now())) };
      };
      const legit = (c) => Object.values(c).every(Boolean);
      const blk = ((all["private/" + u.uid] || {}).blocked || []).includes(other) || ((all["private/" + other] || {}).blocked || []).includes(u.uid);
      const mine = checks(u.uid), theirs = checks(other), both = legit(mine) && legit(theirs) && !blk;
      const myS = all["shares/" + thread + "|" + u.uid], thS = all["shares/" + thread + "|" + other];
      return { blocked: blk, myChecks: mine, theirChecks: theirs, bothLegit: both, iShared: myS ? myS.fields : [], theyShared: both && thS ? thS.snap : null, theyOffered: thS ? thS.fields : [] };
    },
    async shareContact(thread, fields) {
      const c = await api.threadContacts(thread), u = me();
      if (!Object.values(c.myChecks).every(Boolean)) throw new Error("Finish your checks first: confirm your email, add your mobile, and accept the current terms.");
      if (!Object.values(c.theirChecks).every(Boolean)) throw new Error("The other person hasn't passed AAT's checks yet, so details can't be swapped.");
      if (c.blocked) throw new Error("Details can't be shared because one of you has blocked the other.");
      const pv = docs()["private/" + u.uid] || {}, snap = {};
      for (const f of fields) snap[f] = f === "phone" ? pv.phone : f === "email" ? u.email : (pv.addresses || [])[0] || "";
      await api.set("shares/" + thread + "|" + u.uid, { fields, snap, at: Date.now() }); return snap;
    },
    async unshareContact(thread) { const u = me(); await api.del("shares/" + thread + "|" + u.uid); },

    // Demo version of the server's delete_my_account: removes the account and personal data,
    // keeps completed orders (with names removed) as a business would for tax records.
    async deleteAccount(uid) {
      const all = docs(), gone = "Former member";
      for (const [p, d] of Object.entries(all)) {
        if (p === "profiles/" + uid || p === "private/" + uid) delete all[p];
        else if (p.startsWith("listings/") && d.providerId === uid) delete all[p];
        else if (p.startsWith("orders/") && !p.includes("/messages/") && (d.consumerId === uid || d.providerId === uid)) {
          if (d.consumerId === uid) Object.assign(d, { consumerName: gone, consumerPhone: "", address: "" });
          if (d.providerId === uid) Object.assign(d, { providerName: gone, providerPhone: "" });
        } else if (p.startsWith("reviews/") && d.reviewerId === uid) d.reviewerName = gone;
      }
      write(KEY, all);
      const users = read(AUTH, {}); for (const [k, u] of Object.entries(users)) if (u.uid === uid) delete users[k];
      write(AUTH, users); localStorage.removeItem(SESSION); notify(); authSubs.forEach((f) => f());
    },
  };
  return api;
}

/* ============================== LIVE ============================== */
export async function createFirebaseStore(config) {
  const base = "https://www.gstatic.com/firebasejs/10.12.2/";
  const { initializeApp } = await import(base + "firebase-app.js");
  const A = await import(base + "firebase-auth.js");
  const F = await import(base + "firebase-firestore.js");
  const app = initializeApp(config);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const ref = (p) => F.doc(db, p);

  const nice = (e) => {
    const m = {
      "auth/email-already-in-use": "An account with this email already exists. Log in instead.",
      "auth/invalid-email": "That email address doesn't look right.",
      "auth/weak-password": "Password must be at least 6 characters.",
      "auth/invalid-credential": "Email or password is incorrect.",
      "auth/wrong-password": "Email or password is incorrect.",
      "auth/user-not-found": "Email or password is incorrect.",
      "auth/too-many-requests": "Too many attempts. Wait a minute and try again.",
      "auth/unauthorized-domain": "This web address isn't allowed yet. Add it in Firebase → Authentication → Settings → Authorized domains.",
      "auth/operation-not-allowed": "Email/password sign-in isn't switched on in Firebase (README Part 2, step 4).",
      "permission-denied": "Not allowed. Your account may be suspended, or the security rules need publishing (README Part 2, step 6).",
    };
    return new Error(m[e.code] || e.message || "Something went wrong. Please try again.");
  };
  const w = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw nice(e); } };
  const asUser = (u) => (u ? { uid: u.uid, email: (u.email || "").toLowerCase(), verified: !!u.emailVerified } : null);

  return {
    mode: "live",
    onAuth: (cb) => A.onAuthStateChanged(auth, (u) => cb(asUser(u))),
    register: w(async (email, pw) => {
      const bad = passwordProblem(pw, email); if (bad) throw new Error(bad);
      const c = await A.createUserWithEmailAndPassword(auth, email.trim(), pw);
      A.sendEmailVerification(c.user).catch(() => {});
      return asUser(c.user);
    }),
    login: w(async (email, pw) => { await A.signInWithEmailAndPassword(auth, email.trim(), pw); }),
    logout: w(async () => { await A.signOut(auth); }),
    resetPassword: w(async (email) => { await A.sendPasswordResetEmail(auth, email.trim()); }),
    sendVerification: w(async () => { if (auth.currentUser) await A.sendEmailVerification(auth.currentUser); }),
    // Re-reads the account and refreshes the sign-in token so a just-clicked verification link takes effect.
    refreshUser: w(async () => { const u = auth.currentUser; if (!u) return null; await u.reload(); await u.getIdToken(true); return asUser(auth.currentUser); }),

    get: w(async (p) => { const s = await F.getDoc(ref(p)); return s.exists() ? { id: s.id, ...s.data() } : null; }),
    set: w(async (p, d, merge) => { await F.setDoc(ref(p), d, merge ? { merge: true } : {}); }),
    update: w(async (p, d) => { await F.updateDoc(ref(p), d); }),
    add: w(async (c, d) => (await F.addDoc(F.collection(db, c), d)).id),
    del: w(async (p) => { await F.deleteDoc(ref(p)); }),
    newId: (c) => c + "/" + F.doc(F.collection(db, c)).id,
    listen(coll, where, cb, err) {
      let q = F.collection(db, coll);
      if (where && where.length) q = F.query(q, ...where.map(([f, op, v]) => F.where(f, op, v)));
      return F.onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => err && err(nice(e)));
    },
    transact: w(async (fn) => F.runTransaction(db, async (tx) => fn({
      get: async (p) => { const s = await tx.get(ref(p)); return s.exists() ? { id: s.id, ...s.data() } : null; },
      set: (p, d) => tx.set(ref(p), d),
      update: (p, d) => tx.update(ref(p), d),
    }))),
  };
}

/* ============================== LIVE: SUPABASE ============================== */
// Each collection is a table with columns (id text, data jsonb). Messages also carry order_id.
// Security lives in supabase.sql: Row Level Security policies, validation triggers and two
// server functions (accept_order, release_order) that change stock and bookings atomically.
const TABLE = { profiles: "profiles", suspensions: "suspensions", listings: "listings", enquiries: "enquiries",
  orders: "orders", reviews: "reviews", searches: "searches", reports: "reports" };
function where_(path) {
  const s = path.split("/");
  if (s[0] === "orders" && s[2] === "messages") return { table: "messages", parentCol: "order_id", parent: s[1], id: s[3] };
  if (s[0] === "enquiries" && s[2] === "messages") return { table: "enquiry_messages", parentCol: "enquiry_id", parent: s[1], id: s[3] };
  if (!TABLE[s[0]]) throw new Error("Unknown collection: " + s[0]);
  return { table: TABLE[s[0]], id: s[1] };
}
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : newId());

function loadVendorSupabase() {
  return new Promise((res, rej) => {
    if (window.supabase && window.supabase.createClient) return res(window.supabase);
    const s = document.createElement("script"); s.src = "js/vendor/supabase.js";
    s.onload = () => (window.supabase && window.supabase.createClient ? res(window.supabase) : rej(new Error("js/vendor/supabase.js is not the Supabase library.")));
    s.onerror = () => rej(new Error("js/vendor/supabase.js is missing. Download it (README Part 2, step 11) or set selfHost: false."));
    document.head.appendChild(s);
  });
}

export async function createSupabaseStore(config) {
  // selfHost: load the Supabase library from this site (js/vendor/supabase.js) so visitors' browsers never contact jsDelivr.
  const { createClient } = config.selfHost ? await loadVendorSupabase() : await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  const sb = createClient(config.url, config.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  // Email links (confirm, reset) must open the website. Inside the phone apps the page address is
  // capacitor://localhost, so use config.siteUrl there.
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const here = native && window.AAT_CONFIG && window.AAT_CONFIG.siteUrl ? window.AAT_CONFIG.siteUrl : location.origin + location.pathname;

  const nice = (e) => {
    const msg = (e && (e.message || e.error_description)) || "Something went wrong. Please try again.";
    if (/Email not confirmed/i.test(msg)) return new Error("Please confirm your email first: open the link we sent you, then log in. (Check spam.)");
    if (/Invalid login credentials/i.test(msg)) return new Error("Email or password is incorrect.");
    if (/User already registered/i.test(msg)) return new Error("An account with this email already exists. Log in instead.");
    if (/Password should be at least/i.test(msg)) return new Error("Password is too short. Use at least 10 characters.");
    if (/rate limit|too many|429/i.test(msg)) return new Error("Too many attempts. Wait a few minutes and try again.");
    if (/captcha/i.test(msg)) return new Error("The robot check failed or expired. Please try again.");
    if (/aal2|AAL2|mfa/i.test(msg) && !/factor/i.test(msg)) return new Error("Enter the 6-digit code from your authenticator app first.");
    if (/weak|pwned|leaked|known to be/i.test(msg)) return new Error("That password has appeared in a data breach. Please choose a different one.");
    if (/same.*password|different from the old/i.test(msg)) return new Error("Choose a password that's different from your current one.");
    if (e && (e.code === "42501" || /row-level security/i.test(msg))) return new Error("Not allowed. Your account may be suspended, or the database setup (supabase.sql) needs running again.");
    return new Error(msg);
  };
  const ok = ({ data, error }) => { if (error) throw nice(error); return data; };
  const asUser = (u) => (u ? { uid: u.id, email: (u.email || "").toLowerCase(), verified: !!u.email_confirmed_at, meta: u.user_metadata || {} } : null);
  const rowsOf = (data) => (data || []).map((r) => ({ id: r.id, ...(r.data || {}) }));

  // Private details live in the database's locked "vault" section, reached only through 3 server functions.
  const myId = async () => (await sb.auth.getSession()).data?.session?.user?.id || null;
  async function getPrivate(id) {
    const me = await myId();
    const data = ok(id === me ? await sb.rpc("my_private") : await sb.rpc("admin_private", { p_uid: id, p_reason: "" }));
    return data ? { id, ...data } : null;
  }
  async function savePrivate(id, value, merge) {
    if (id !== (await myId())) throw new Error("You can only change your own private details.");
    const { id: _drop, ...clean } = value || {};
    ok(await sb.rpc("save_my_private", { p_patch: clean, p_merge: !!merge }));
  }
  const isPrivate = (path) => path.startsWith("private/");
  // Consent records and the audit log live in the "vault_records" section: read and added only through
  // server functions. These lists refresh after each addition, and every 30 seconds while open.
  const VAULT_LISTS = { consents: { read: "my_consents", add: "add_consent" }, audit: { read: "admin_audit", add: "add_audit" } };
  const vaultSubs = new Set();
  const refreshVault = (coll) => vaultSubs.forEach((v) => v.coll === coll && v.load());

  async function get(path) {
    if (isPrivate(path)) return getPrivate(path.slice(8));
    const w = where_(path);
    const { data, error } = await sb.from(w.table).select("id,data").eq("id", w.id).maybeSingle();
    if (error) throw nice(error);
    return data ? { id: data.id, ...(data.data || {}) } : null;
  }
  async function set(path, value, merge) {
    if (isPrivate(path)) return savePrivate(path.slice(8), value, merge);
    const w = where_(path), old = await get(path);
    const { id: _drop, ...prev } = old || {};
    const next = merge && old ? { ...prev, ...value } : value;
    if (old) ok(await sb.from(w.table).update({ data: next }).eq("id", w.id));
    else ok(await sb.from(w.table).insert(w.parentCol ? { id: w.id, [w.parentCol]: w.parent, data: next } : { id: w.id, data: next }));
  }
  async function update(path, value) {
    if (isPrivate(path)) return savePrivate(path.slice(8), value, true);
    const old = await get(path);
    if (!old) throw new Error("That record no longer exists.");
    const { id: _drop, ...prev } = old;
    ok(await sb.from(where_(path).table).update({ data: { ...prev, ...value } }).eq("id", where_(path).id));
  }

  let ch = 0;
  return {
    mode: "live",
    onAuth(cb) {
      sb.auth.getSession().then(({ data }) => cb(asUser(data.session?.user)));
      const { data } = sb.auth.onAuthStateChange(async (event, session) => {
        // The reset link opens AAT with a short recovery session: the app shows a "choose a new password" form.
        if (event === "PASSWORD_RECOVERY") setTimeout(() => window.dispatchEvent(new Event("aat:recovery")), 300);
        if (event !== "INITIAL_SESSION") cb(asUser(session?.user));
      });
      return () => data.subscription.unsubscribe();
    },
    async register(email, password, profile, opts = {}) {
      const bad = passwordProblem(password, email); if (bad) throw new Error(bad);
      const data = ok(await sb.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: here, captchaToken: opts.captchaToken || undefined, data: { aatProfile: profile || null } } }));
      // With "Confirm email" on, Supabase gives the same answer for new and existing emails, so nobody can test which emails have accounts.
      if (!data.session) return { needsConfirm: true, email: email.trim() };
      return asUser(data.user);
    },
    async login(email, password, opts = {}) { ok(await sb.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken: opts.captchaToken || undefined } })); },
    async logout() { ok(await sb.auth.signOut({ scope: "local" })); },
    async logoutEverywhere() { ok(await sb.auth.signOut({ scope: "global" })); },
    // Always looks the same whether or not the email has an account.
    async resetPassword(email, opts = {}) { ok(await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: here, captchaToken: opts.captchaToken || undefined })); },
    async changePassword(pw) {
      const bad = passwordProblem(pw, (await sb.auth.getUser()).data?.user?.email || ""); if (bad) throw new Error(bad);
      const r = await sb.auth.updateUser({ password: pw });
      if (!r.error) return { done: true };
      // "Secure password change" on: an old login must confirm with a code sent by email.
      if (r.error.code === "reauthentication_needed" || /reauthenticat/i.test(r.error.message || "")) { ok(await sb.auth.reauthenticate()); return { needsCode: true }; }
      throw nice(r.error);
    },
    async changePasswordWithCode(pw, code) { ok(await sb.auth.updateUser({ password: pw, nonce: String(code || "").trim() })); },
    // Two-step sign-in (TOTP authenticator app).
    async mfaState() {
      const a = ok(await sb.auth.mfa.getAuthenticatorAssuranceLevel()), f = ok(await sb.auth.mfa.listFactors());
      return { current: a.currentLevel, next: a.nextLevel, factors: (f.totp || []).filter((x) => x.status === "verified") };
    },
    async mfaNeeded() { const a = ok(await sb.auth.mfa.getAuthenticatorAssuranceLevel()); return a.nextLevel === "aal2" && a.currentLevel !== "aal2"; },
    async mfaEnroll() {
      const f = ok(await sb.auth.mfa.listFactors());
      for (const x of (f.all || []).filter((x) => x.factor_type === "totp" && x.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: x.id });
      const d = ok(await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "AAT " + new Date().toISOString().slice(0, 16) }));
      return { factorId: d.id, qr: d.totp.qr_code, secret: d.totp.secret };
    },
    async mfaVerify(factorId, code) { ok(await sb.auth.mfa.challengeAndVerify({ factorId, code: String(code).trim() })); },
    async mfaCode(code) {
      const f = ok(await sb.auth.mfa.listFactors()), t = (f.totp || []).find((x) => x.status === "verified");
      if (!t) throw new Error("Two-step sign-in isn't set up for this account.");
      ok(await sb.auth.mfa.challengeAndVerify({ factorId: t.id, code: String(code).trim() }));
    },
    async mfaDisable(factorId) { ok(await sb.auth.mfa.unenroll({ factorId })); await sb.auth.refreshSession(); },
    async sendVerification(email) { ok(await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: here } })); },
    async refreshUser() { const d = ok(await sb.auth.getUser()); return asUser(d.user); },

    get, set, update,
    async add(coll, value) {
      if (VAULT_LISTS[coll]) { const id = ok(await sb.rpc(VAULT_LISTS[coll].add, { p: value })); refreshVault(coll); return id; }
      const id = uuid(); await set(coll + "/" + id, value); return id;
    },
    async del(path) { const w = where_(path); ok(await sb.from(w.table).delete().eq("id", w.id)); },
    newId: (coll) => coll + "/" + uuid(),
    listen(coll, filters, cb, err) {
      if (VAULT_LISTS[coll]) {
        let alive = true;
        const sub = { coll, load: async () => {
          const { data, error } = await sb.rpc(VAULT_LISTS[coll].read);
          if (!alive) return;
          if (error) { err && err(nice(error)); return; }
          cb(data || []);
        } };
        vaultSubs.add(sub); sub.load(); const t = setInterval(sub.load, 30000);
        return () => { alive = false; clearInterval(t); vaultSubs.delete(sub); };
      }
      const s = coll.split("/"), nested = s.length === 3 ? where_(coll + "/x") : null;
      const table = nested ? nested.table : TABLE[s[0]], parentCol = nested && nested.parentCol, order = nested ? nested.parent : null;
      let timer = null, alive = true;
      const load = async () => {
        const t0 = performance.now();
        let q = sb.from(table).select("id,data");
        if (order) q = q.eq(parentCol, order);
        for (const [f, op, v] of filters || []) if (op === "==") q = q.eq(`data->>${f}`, String(v));
        const { data, error } = await q.limit(1000);
        reportSlowCall("read " + table, performance.now() - t0);
        if (!alive) return;
        if (error) { err && err(nice(error)); return; }
        cb(rowsOf(data));
      };
      const soon = () => { clearTimeout(timer); timer = setTimeout(load, 150); };
      const channel = sb.channel(`aat-${table}-${++ch}`)
        .on("postgres_changes", { event: "*", schema: "public", table, ...(order ? { filter: `${parentCol}=eq.${order}` } : {}) }, soon)
        .subscribe();
      load();
      return () => { alive = false; clearTimeout(timer); sb.removeChannel(channel); };
    },
    // No client transactions in Supabase: reads and writes run in order, and the database's
    // triggers re-check stock, bookings and fees, so a stale read can't create a bad order.
    async transact(fn) { return fn({ get, set: (p, d) => set(p, d), update: (p, d) => update(p, d) }); },
    // Atomic server functions (see supabase.sql).
    async acceptOrder(orderId, phone, history) { ok(await sb.rpc("accept_order", { p_order: orderId, p_phone: phone, p_history: history })); },
    async releaseOrder(orderId, patch) { ok(await sb.rpc("release_order", { p_order: orderId, p_patch: patch })); },
    // GDPR / APP right to erasure: runs on the server (see delete_my_account in supabase.sql).
    async deleteAccount() { ok(await sb.rpc("delete_my_account")); await sb.auth.signOut(); },
    // Monitoring: anonymous performance reports, and the owner's security & health report (admins only).
    logMetric(kind, value, label) { sb.rpc("log_client_metric", { p: { kind, value, label } }).then(() => {}, () => {}); },
    async securityReport() { return ok(await sb.rpc("security_report")); },
    async runSecurityScan() { return ok(await sb.rpc("run_security_scan")); },
    async adminWatch() { return ok(await sb.rpc("admin_watch")); },
    async lockdownLevel() { const { data, error } = await sb.rpc("lockdown_level"); return error ? "off" : data; },
    // Contact sharing: only between two checked members, only the fields each chooses.
    async threadContacts(thread) { return ok(await sb.rpc("thread_contacts", { p_thread: thread })); },
    async shareContact(thread, fields) { return ok(await sb.rpc("share_contact", { p_thread: thread, p_fields: fields })); },
    async unshareContact(thread) { ok(await sb.rpc("unshare_contact", { p_thread: thread })); },
    // Sign-up details wait in the account's metadata until the first login; clear them once saved.
    async clearSignupData() { try { await sb.auth.updateUser({ data: { aatProfile: null } }); } catch {} },
  };
}
