// ============================================================
//  AAAP settings — the only file you need to edit.
// ============================================================

window.AAAP_CONFIG = {
  // App name and tagline shown in the header.
  appName: "AAAP",
  tagline: "Post anything. Pick it up or get it delivered.",

  // Currency used for every price.
  currency: "AUD",
  locale: "en-AU",

  // Commission the app keeps from each sale (0.10 = 10% of the item price).
  // It is taken from the seller's payout. Delivery fees go to the seller in full.
  commissionRate: 0.10,

  // Email addresses that can see the "Earnings" page (your commission totals).
  // Use the same email you register with in the app.
  adminEmails: ["you@example.com"],

  // ----------------------------------------------------------
  //  LIVE MODE (shared accounts and listings for everyone)
  //  Leave as null to run in DEMO MODE (data stays in each browser).
  //  To go live, paste your Firebase web config here — see README.md, Part 2.
  // ----------------------------------------------------------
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
