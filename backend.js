// Data layer. Two interchangeable backends with the same methods:
//   - Local (demo mode): everything in this browser's localStorage.
//   - Firebase (live mode): real accounts + shared database for everyone.

const uidGen = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/* ------------------------------------------------------------------ */
/*  DEMO MODE                                                          */
/* ------------------------------------------------------------------ */
export function createLocalBackend() {
  const P = "aaap.v1.";
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(P + k)) ?? d; } catch { return d; } };
  const save = (k, v) => {
    try { localStorage.setItem(P + k, JSON.stringify(v)); }
    catch { throw new Error("This browser's storage is full. Remove a listing or use fewer photos."); }
  };
  const subs = { auth: new Set(), data: new Set() };
  const emit = (n) => subs[n].forEach((f) => f());
  window.addEventListener("storage", () => { emit("auth"); emit("data"); });

  async function hash(text) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const currentUser = () => {
    const uid = load("session", null);
    if (!uid) return null;
    const u = Object.values(load("users", {})).find((x) => x.uid === uid);
    return u ? { uid: u.uid, email: u.email } : null;
  };
  const coll = (name) => load(name, {});
  const put = (name, id, data) => { const c = coll(name); c[id] = data; save(name, c); emit("data"); };
  const patch = (name, id, data) => { const c = coll(name); if (!c[id]) throw new Error("Not found"); c[id] = { ...c[id], ...data }; save(name, c); emit("data"); };

  return {
    mode: "demo",
    onAuth(cb) { const f = () => cb(currentUser()); subs.auth.add(f); f(); return () => subs.auth.delete(f); },
    async register(email, password) {
      email = email.trim().toLowerCase();
      const users = load("users", {});
      if (users[email]) throw new Error("An account with this email already exists. Log in instead.");
      if (password.length < 6) throw new Error("Password must be at least 6 characters.");
      const uid = uidGen();
      users[email] = { uid, email, hash: await hash(email + "|" + password) };
      save("users", users); save("session", uid); emit("auth");
      return { uid, email };
    },
    async login(email, password) {
      email = email.trim().toLowerCase();
      const u = load("users", {})[email];
      if (!u || u.hash !== (await hash(email + "|" + password))) throw new Error("Email or password is incorrect.");
      save("session", u.uid); emit("auth");
    },
    async logout() { localStorage.removeItem(P + "session"); emit("auth"); },
    async resetPassword() { throw new Error("Password reset works in live mode only. In demo mode, register a new account."); },

    async getProfile(uid) { return coll("profiles")[uid] || null; },
    async saveProfile(uid, data) { put("profiles", uid, { ...(coll("profiles")[uid] || {}), ...data }); },
    async getPrivate(uid) { return coll("private")[uid] || null; },
    async savePrivate(uid, data) { put("private", uid, data); },

    listenListings(cb) {
      const f = () => cb(Object.entries(coll("listings")).map(([id, d]) => ({ id, ...d })));
      subs.data.add(f); f(); return () => subs.data.delete(f);
    },
    async addListing(data) { const id = uidGen(); put("listings", id, data); return id; },
    async updateListing(id, data) { patch("listings", id, data); },
    async deleteListing(id) { const c = coll("listings"); delete c[id]; save("listings", c); emit("data"); },

    listenMyOrders(uid, cb) {
      const f = () => cb(Object.entries(coll("orders")).map(([id, d]) => ({ id, ...d }))
        .filter((o) => o.buyerId === uid || o.sellerId === uid));
      subs.data.add(f); f(); return () => subs.data.delete(f);
    },
    listenAllOrders(cb) {
      const f = () => cb(Object.entries(coll("orders")).map(([id, d]) => ({ id, ...d })));
      subs.data.add(f); f(); return () => subs.data.delete(f);
    },
    async placeOrder(order, listingId) {
      const l = coll("listings")[listingId];
      if (!l || l.status !== "available") throw new Error("Sorry, this item was just reserved by someone else.");
      const id = uidGen();
      const o = coll("orders"); o[id] = order; save("orders", o);
      patch("listings", listingId, { status: "reserved", buyerId: order.buyerId, updatedAt: Date.now() });
      return id;
    },
    async updateOrder(id, data, listingId, listingPatch) {
      patch("orders", id, data);
      if (listingId && listingPatch) { try { patch("listings", listingId, listingPatch); } catch {} }
    },
  };
}

/* ------------------------------------------------------------------ */
/*  LIVE MODE (Firebase Auth + Cloud Firestore)                         */
/* ------------------------------------------------------------------ */
export async function createFirebaseBackend(config) {
  const V = "10.12.2";
  const base = `https://www.gstatic.com/firebasejs/${V}/`;
  const { initializeApp } = await import(base + "firebase-app.js");
  const A = await import(base + "firebase-auth.js");
  const F = await import(base + "firebase-firestore.js");

  const app = initializeApp(config);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const friendly = (e) => {
    const map = {
      "auth/email-already-in-use": "An account with this email already exists. Log in instead.",
      "auth/invalid-email": "That email address doesn't look right.",
      "auth/weak-password": "Password must be at least 6 characters.",
      "auth/invalid-credential": "Email or password is incorrect.",
      "auth/wrong-password": "Email or password is incorrect.",
      "auth/user-not-found": "Email or password is incorrect.",
      "auth/too-many-requests": "Too many attempts. Wait a minute and try again.",
      "auth/operation-not-allowed": "Email/password sign-in isn't switched on in Firebase yet (README Part 2, step 4).",
      "permission-denied": "The database refused this. Check the security rules are published (README Part 2, step 6).",
    };
    return new Error(map[e.code] || e.message || "Something went wrong.");
  };
  const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { throw friendly(e); } };

  return {
    mode: "live",
    onAuth(cb) { return A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: (u.email || "").toLowerCase() } : null)); },
    register: wrap(async (email, password) => {
      const c = await A.createUserWithEmailAndPassword(auth, email.trim(), password);
      return { uid: c.user.uid, email: c.user.email.toLowerCase() };
    }),
    login: wrap(async (email, password) => { await A.signInWithEmailAndPassword(auth, email.trim(), password); }),
    logout: wrap(async () => { await A.signOut(auth); }),
    resetPassword: wrap(async (email) => { await A.sendPasswordResetEmail(auth, email.trim()); }),

    getProfile: wrap(async (uid) => { const s = await F.getDoc(F.doc(db, "profiles", uid)); return s.exists() ? s.data() : null; }),
    saveProfile: wrap(async (uid, data) => { await F.setDoc(F.doc(db, "profiles", uid), data, { merge: true }); }),
    getPrivate: wrap(async (uid) => { const s = await F.getDoc(F.doc(db, "private", uid)); return s.exists() ? s.data() : null; }),
    savePrivate: wrap(async (uid, data) => { await F.setDoc(F.doc(db, "private", uid), data, { merge: true }); }),

    listenListings(cb, onErr) {
      return F.onSnapshot(F.collection(db, "listings"), (s) => cb(rows(s)), (e) => onErr && onErr(friendly(e)));
    },
    addListing: wrap(async (data) => (await F.addDoc(F.collection(db, "listings"), data)).id),
    updateListing: wrap(async (id, data) => { await F.updateDoc(F.doc(db, "listings", id), data); }),
    deleteListing: wrap(async (id) => { await F.deleteDoc(F.doc(db, "listings", id)); }),

    listenMyOrders(uid, cb, onErr) {
      let bought = [], sold = [];
      const push = () => { const m = new Map(); [...bought, ...sold].forEach((o) => m.set(o.id, o)); cb([...m.values()]); };
      const err = (e) => onErr && onErr(friendly(e));
      const u1 = F.onSnapshot(F.query(F.collection(db, "orders"), F.where("buyerId", "==", uid)), (s) => { bought = rows(s); push(); }, err);
      const u2 = F.onSnapshot(F.query(F.collection(db, "orders"), F.where("sellerId", "==", uid)), (s) => { sold = rows(s); push(); }, err);
      return () => { u1(); u2(); };
    },
    listenAllOrders(cb, onErr) {
      return F.onSnapshot(F.collection(db, "orders"), (s) => cb(rows(s)), (e) => onErr && onErr(friendly(e)));
    },
    placeOrder: wrap(async (order, listingId) => {
      const lref = F.doc(db, "listings", listingId);
      const oref = F.doc(F.collection(db, "orders"));
      await F.runTransaction(db, async (tx) => {
        const l = await tx.get(lref);
        if (!l.exists() || l.data().status !== "available") throw new Error("Sorry, this item was just reserved by someone else.");
        tx.set(oref, order);
        tx.update(lref, { status: "reserved", buyerId: order.buyerId, updatedAt: Date.now() });
      });
      return oref.id;
    }),
    updateOrder: wrap(async (id, data, listingId, listingPatch) => {
      const b = F.writeBatch(db);
      b.update(F.doc(db, "orders", id), data);
      if (listingId && listingPatch) b.update(F.doc(db, "listings", listingId), listingPatch);
      await b.commit();
    }),
  };
}
