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
  adminEmails: ["marzdaniel05@hotmail.com"],

  // ---- Legal details shown in the Terms, Privacy Policy and other pages ----
  // Replace every [BRACKETED] value before launch, and have a lawyer review the pages.
  legal: {
    companyName: "[AAT Pty Ltd]",
    abn: "[ABN]",
    address: "[Registered business address]",
    privacyEmail: "[privacy@your-domain.com.au]",
    supportEmail: "[support@your-domain.com.au]",
    copyrightEmail: "[copyright@your-domain.com.au]",
    governingLaw: "New South Wales, Australia",
    minAge: 18,
    // Change this date whenever you change the Terms or Privacy Policy. Everyone is then asked
    // to accept the new version at their next login. Must match current_terms_version() in supabase.sql.
    termsVersion: "2026-12-10",
  },

  // ---- Privacy switches ----
  privacy: {
    // NEVER turn on session replay, keystroke logging or screen recording tools (for example
    // Hotjar, FullStory, LogRocket, Microsoft Clarity). Recording what people type or do can be
    // treated as wiretapping or unlawful interception in several countries, and has led to lawsuits.
    sessionReplay: false,
    // The map loads tiles from OpenStreetMap, which sees the viewer's IP address, so it asks first.
    askBeforeMap: true,
  },

  // Popular searches shown on the home screen.
  popularSearches: ["marshmallows", "ice", "drill", "ladder", "lawn mowing", "projector", "pressure washer", "tent"],

  // ---- LIVE MODE: SUPABASE (recommended) ----
  // null = DEMO MODE (data stays in each person's browser).
  // Paste your Supabase Project URL and anon (public) key here (README Part 2).
  // NEVER put the service_role / secret key here: it would bypass all security rules.
  supabase: {
  url: "https://fewfbkyhxfkigflmbqyi.supabase.co/rest/v1/",
  anonKey: "sb_publishable_E2O1qKVyuIR-iTj6wQApqg_QdBK53ah",
  selfHost: false
},,

  // OPTIONAL robot check on sign-up, login and password reset (Cloudflare Turnstile, free).
  // 1. Cloudflare dashboard › Turnstile › Add site (your GitHub Pages domain). 2. Put the SECRET key in
  // Supabase › Authentication › Attack Protection › CAPTCHA (provider Turnstile). 3. Put the SITE key here:
  //   captcha: { provider: "turnstile", siteKey: "0x4AAAAAAA..." },
  captcha: null,
  // supabase: {
  //   url: "https://abcdefghijklm.supabase.co",
  //   anonKey: "eyJhbGciOi...",  // or the newer "sb_publishable_..." key
  //   selfHost: false            // true after you put supabase.js in js/vendor/ (README Part 2, step 11)
  // },

  // Your live web address. Used by the phone apps so email links (confirm, reset) open the website.
  siteUrl: "https://mosphie.github.io/AAAP/",

  // ---- LIVE MODE: FIREBASE (alternative; leave null if you use Supabase) ----
  firebase: null
};
