// ============================================================
//  AAT — Anything Anywhere Anytime
//  Settings. This is the only file you normally need to edit.
// ============================================================

window.AAT_CONFIG = {
  appName: "AAT",
  fullName: "Anything Anywhere Anytime",
  tagline: "Whatever you need, find it nearby.",

  currency: "AUD",
  locale: "en-AU",

  // ---- Fees (shown to everyone before checkout) ----
  // Provider commission: taken from the provider's payout.
  commissionRate: 0.10,
  // Consumer service fee: added to what the consumer pays.
  serviceFeeRate: 0.05,
  // Minimum consumer service fee in cents (0 = no minimum). Helps tiny orders cover costs.
  minServiceFeeCents: 0,
  //  If you change any of these three numbers, change them in firestore.rules too.

  // Default map / search centre before someone shares their location (Sydney CBD).
  defaultLocation: { lat: -33.8688, lng: 151.2093, label: "Sydney NSW" },

  // Emails that can open the Admin dashboard. Must match isAdmin() in firestore.rules.
  adminEmails: ["you@example.com"],

  // Popular searches shown on the home screen.
  popularSearches: ["marshmallows", "ice", "drill", "ladder", "lawn mowing", "projector", "pressure washer", "tent"],

  // ---- LIVE MODE ----
  // null = DEMO MODE (data stays in each person's browser).
  // Paste your Firebase web config here to share one marketplace with everyone (README Part 2).
  firebase: null
  // firebase: {
  //   apiKey: "....",
  //   authDomain: "your-project.firebaseapp.com",
  //   projectId: "your-project",
  //   storageBucket: "your-project.appspot.com",
  //   messagingSenderId: "....",
  //   appId: "...."
  // }
};
