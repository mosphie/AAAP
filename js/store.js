// Data layer with two interchangeable backends and one API:
//   get(path)  set(path, data, merge)  update(path, data)  add(collection, data)  del(path)
//   listen(collection, [[field,"==",value]], onRows, onError)  transact(async t => { t.get / t.set / t.update })
//   auth: onAuth, register, login, logout, resetPassword, sendVerification
// DEMO mode keeps everything in this browser. LIVE mode uses Firebase Auth + Cloud Firestore.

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
      if (password.length < 6) throw new Error("Password must be at least 6 characters.");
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
