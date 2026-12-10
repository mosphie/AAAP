# AAT: Anything Anywhere Anytime

**Whatever you need, find it nearby.**

AAT is a location-based, peer-to-peer marketplace. One account lets anyone be both a **provider** and a **consumer** across three transaction types:

| Type | What happens | Pricing |
|---|---|---|
| **Rent / Hire** | Borrow an item for a set period and give it back | per hour, day or week, plus an optional refundable deposit |
| **Buy / Sell** | Buy products and consumables outright, from marshmallows to furniture | per item or unit, with stock quantities |
| **Services** | Book someone to do a job: mowing, cleaning, moving, assembly | per hour or fixed price per job |

There is no Give / Share: every listing has a price.

**How AAT earns money.** Fees are shown before checkout:
- **Provider commission: 10%**, deducted from the provider's payout.
- **Consumer service fee: 5%**, added to what the consumer pays.

For example, hiring a pressure washer for 2 days at $30/day: the consumer pays **$63**, the provider receives **$54**, and AAT earns **$9**.

> **This is a test version.** Payments, payouts and deposits are *simulated*: no real money moves. Everything else works for real. That includes accounts, sign-up checks, listings, search, bookings, messaging, reviews, privacy tools and the admin dashboard.

> **Legal documents are templates, not legal advice.** Have an Australian lawyer review them before you take real users or payments (Part 8).

**Contents**
- [What's in this version](#whats-in-this-version)
- [Files](#files)
- [Part 1: Put it on GitHub](#part-1-put-it-on-github-about-10-minutes)
- [Part 2: Build the Supabase database](#part-2-build-the-supabase-database-about-30-minutes)
- [Part 3: How sign-up and login work, and how to test them](#part-3-how-sign-up-and-login-work-and-how-to-test-them)
- [Part 4: Test the 10 pm barbecue](#part-4-test-the-10-pm-barbecue-and-everything-else)
- [Part 5: Install it on a phone as a web app](#part-5-install-it-on-a-phone-as-a-web-app-free-no-app-store)
- [Part 6: Apple App Store (iPhone and iPad)](#part-6-apple-app-store-iphone-and-ipad)
- [Part 7: Google Play (Android)](#part-7-google-play-android)
- [Part 8: Legal and privacy checklist before launch](#part-8-legal-and-privacy-checklist-before-launch)
- [Changing things](#changing-things) · [Troubleshooting](#troubleshooting) · [What comes next](#whats-simulated-and-what-comes-next)

---

## What's in this version

**Sign-up in 4 steps**
1. Login: email and password.
2. Age: date of birth, checked on the device. The date is **never stored**; AAT records only "confirmed 18+". Under-18s are stopped.
3. Agreements: Terms, Privacy Policy and Community rules, each ticked separately. Marketing emails are optional. Each decision is stored as a permanent record with its version and time.
4. Profile, with a privacy collection notice.

After that comes email confirmation, then a short welcome tour on the first login.

**Login security**
- Passwords must be at least 10 characters. Common passwords, keyboard runs and passwords containing your email name are refused.
- Passwords are hashed by Supabase. AAT never stores or sees them.
- After 5 wrong tries the app makes you wait, doubling each time up to 15 minutes. Supabase also limits attempts on its server.
- An optional database hook locks an account for 15 minutes after 5 wrong passwords (Supabase Team plan).
- A wrong email and a wrong password give the same message. "Forgot password" gives the same answer whether or not the email has an account. Neither tells anyone which emails are registered.
- Optional **CAPTCHA** robot check (Cloudflare Turnstile) on sign-up, login and password reset.
- **Two-step sign-in** with an authenticator app (TOTP). It's optional for members and **required for admins**: the database refuses admin actions without it.
- **Change password** asks for an emailed code if your login is old. **Log out of all devices** is in Settings.
- Password reset links open a proper "choose a new password" form.

**Database security (Supabase)**
- Row Level Security is on for every table. Logged-out visitors can only read listings, profiles and reviews, and log a search.
- Private details (mobile, addresses, ABN) are visible only to their owner, and to admins for disputes.
- People must confirm their email, be 18 or over, and accept the current terms before they can list or order.
- Fees, stock and booking clashes are re-checked on the server.
- Consent records and the admin audit log can't be edited or deleted.
- 115 automated database tests pass (see Part 3).

**Privacy**
- **No IP leaks to third parties by default:**
  - the Inter font is hosted with the app, so there are no Google Fonts
  - the map and OpenStreetMap load only after you agree
  - you can host the Supabase library yourself (Part 2, step 11)
  - a strict Content Security Policy and referrer policy are set
  - the app can't be framed by other sites (clickjacking)
- **No session replay, keystroke logging or screen recording.** These can breach surveillance and wiretapping laws, and AAT doesn't use them (`privacy.sessionReplay: false` in `config.js`).
- **Privacy tools in the app:** download my data, delete my account, marketing and analytics switches, one-click unsubscribe, a storage notice, and a public "delete your account" page.

**Stolen photo protection**
- Location (EXIF/GPS) data is removed from every photo, and photos are watermarked "AAT · name".
- Each photo gets a fingerprint. A copy of another provider's photo sends the listing to admin review.
- Providers must tick that they own the photos.
- Images can't be dragged or right-clicked.
- Anyone can report a listing, and members can block people.

**Legal pages (templates):** Terms of Use, Privacy Policy, Community rules, Copyright and photo takedown, Storage and tracking, and Delete your account. When the terms version changes, everyone must accept the new terms with a button before they continue.

**Phones**
- Installable web app with a home-screen icon and full-screen mode.
- Capacitor project for the Apple App Store and Google Play (Parts 6 and 7).

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout, design and security headers |
| `config.js` | **Your settings**: name, fees, admin emails, Supabase keys, CAPTCHA, legal details, web address |
| `frame-guard.js` | Stops other sites showing AAT inside a frame |
| `manifest.webmanifest`, `sw.js`, `icons/` | Installable phone web app |
| `fonts/` | Self-hosted Inter font (open licence in `OFL.txt`) |
| `js/app.js` | Start-up, navigation, live data |
| `js/security.js` | Password rules, login slow-down, CAPTCHA, two-step sign-in, password change |
| `js/profile.js` | Sign-up steps, login, profile, settings, privacy tools |
| `js/legal.js` | Terms, Privacy Policy and other legal pages |
| `js/browse.js` | Home, search, map, listing page, checkout, report and block |
| `js/list.js` | Create and edit listings, photo protection |
| `js/activity.js` | Orders, bookings, messages, reviews, disputes |
| `js/admin.js` | Admin dashboard |
| `js/core.js` | Fees, location, search engine, photo fingerprints, shared helpers |
| `js/store.js` | Saves data in the browser (demo), or in Supabase or Firebase (live) |
| `supabase.sql` | **The whole database**: tables, security rules, checks and server functions |
| `supabase-lockout-hook.sql` | Optional: lock an account after 5 wrong passwords (Supabase Team plan) |
| `firestore.rules` | Basic rules if you use Firebase instead (the advanced checks are Supabase-only) |
| `mobile/` | Capacitor project for the iPhone and Android apps |

---

## Part 1: Put it on GitHub (about 10 minutes)

*If you uploaded an earlier version, upload these files over the top. GitHub replaces files with the same name. Make sure the new folders (`fonts`, `icons`, `mobile`) and new files (`frame-guard.js`, `js/security.js`, `js/legal.js`, `sw.js`, `manifest.webmanifest`) are there afterwards.*

1. Sign in at <https://github.com>. If you don't have an account, create a free one.
2. Click **+ → New repository**.
   - Name it `aat`.
   - Choose **Public**. GitHub Pages is free for public repositories. Your code is visible, but `config.js` holds only the public anon key, which is safe to publish because the database rules protect the data.
   - If you want the code private, you need a paid GitHub plan for Pages, or a host like Netlify or Cloudflare Pages.
   - Click **Create repository**.
3. Click **"uploading an existing file"**.
   - Open the `AAT-app` folder.
   - Drag in **everything inside it**, including the folders `js`, `fonts`, `icons` and `mobile`.
   - Click **Commit changes**.
4. Check what was uploaded:
   - the `js` folder has 10 files
   - the `fonts` folder has 5 files
   - the `icons` folder has 6 files
5. Go to **Settings → Pages**.
   - Set *Source* to **Deploy from a branch**.
   - Set *Branch* to **main** and **/ (root)**.
   - Click **Save**.
6. After 1–2 minutes your app is live at `https://YOUR-USERNAME.github.io/aat/`.

The app opens in **Demo mode**. Everything works, but data stays in each person's own browser. Do Part 2 so everyone shares one marketplace.

**Never upload** a file containing your Supabase `service_role` or secret key, or your database password.

---

## Part 2: Build the Supabase database (about 30 minutes)

Supabase stores accounts, profiles, listings, orders and messages. `supabase.sql` builds every table and security rule in one go, and you can run it again safely after any change. Menu names in Supabase can differ slightly from these steps.

### A. Create the database

1. **Create the project.**
   - Go to <https://supabase.com>, then click **Start your project**. Signing in with GitHub is easiest.
   - Click **New project** and name it `aat`.
   - Set a long **database password**. Save it in a password manager; you won't need it in the app.
   - Region: **Sydney (ap-southeast-2)**, so Australians' data stays in Australia.
   - Click **Create new project** and wait about 2 minutes.
2. **Edit `supabase.sql` before running it.** Open it in a text editor (Notepad, TextEdit or VS Code). The top of the file lists the 3 things to change:
   - **Admin email:** in `is_admin()`, replace `you@example.com` with the email you'll sign up with.
   - **Fees:** in `orders_validate()`. Leave them as they are unless you changed them in `config.js`.
   - **Terms version:** in `current_terms_version()`. It must match `legal.termsVersion` in `config.js` (`2026-12-10`).
3. **Run it.**
   - In Supabase, open **SQL Editor → New query**.
   - Paste the whole of `supabase.sql` and click **Run**. You should see "Success. No rows returned."
4. **Check it.**
   - **Table Editor** shows 11 tables, each marked as protected by RLS: profiles, private_details, suspensions, listings, orders, messages, reviews, searches, audit, consents and reports.
   - **Advisors → Security Advisor** shows no errors. A warning about leaked-password protection is normal on the Free plan.

### B. Lock down sign-up and login (Authentication menu)

5. **Email sign-in.** Go to **Authentication → Sign In / Providers → Email** and turn on:
   - **Enable Email provider**
   - **Confirm email**: nobody can log in until they click the link
   - **Secure email change**: both the old and new addresses must confirm
   - **Secure password change**: an old login must confirm with an emailed code
   - **Minimum password length: 10**, and password requirements: **letters and digits**
   - **Prevent use of leaked passwords** (Pro plan and above): checks against known breaches
6. **Turn OFF** anything you don't use:
   - **Allow anonymous sign-ins**
   - phone sign-in, and every social provider you haven't set up
7. **URL Configuration.**
   - **Site URL**: `https://YOUR-USERNAME.github.io/aat/`
   - **Redirect URLs**: add that same address. For the phone apps, also add `capacitor://localhost` and `https://localhost`.
   - Don't add wildcards (`*`). They let attackers send login links to their own sites.
8. **Multi-Factor.** Go to **Authentication → Multi-Factor** and make sure **TOTP (authenticator app)** is enabled.
   - **Admins must use it.** The database refuses admin actions until the admin has logged in with a code. See step 14.
9. **Rate limits.** **Authentication → Rate Limits**: the defaults are fine. Keep sign-up and sign-in limits low, for example 30 per 5 minutes per IP address.
10. **Sessions.** **Authentication → Sessions**:
    - turn on **Detect and revoke potentially compromised refresh tokens**
    - keep the access token (JWT) expiry at **3600 seconds** (1 hour)
    - on the Pro plan, you can also set an **inactivity timeout**, for example 30 days
11. **Connect the app.**
    - Go to **Project Settings → API Keys** (on older projects, **Settings → API**).
    - Copy the **Project URL** and the **anon / publishable** key.
    - In GitHub, open `config.js` and click the **pencil**. Replace `supabase: null,` with:
      ```js
      supabase: {
        url: "https://YOUR-PROJECT-ID.supabase.co",
        anonKey: "PASTE-THE-ANON-OR-PUBLISHABLE-KEY",
        selfHost: false
      },
      ```
    - Set `adminEmails: ["your@email.com"]` to the email from step 2.
    - Set `siteUrl` to your GitHub Pages address.
    - Fill in the `legal` block: company name, ABN, address and the 3 email addresses.
    - Click **Commit changes**.
    - **Never** put the `service_role` or **secret** key anywhere in the app. It bypasses every security rule.
    - *Optional, stops browsers contacting jsDelivr:* download <https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js>, upload it to GitHub as `js/vendor/supabase.js`, then set `selfHost: true`. The phone-app build in Part 6 does this for you.
12. **Your own email sender** (needed before real users). Supabase's built-in email sends only a few messages an hour.
    - Go to **Authentication → Emails → SMTP Settings**.
    - Connect a service like Resend, Postmark or Amazon SES, on your own domain with SPF and DKIM set up.
    - Under **Emails → Templates**, edit the wording of **Confirm signup**, **Reset password**, **Change email** and **Reauthentication**.
13. **CAPTCHA (recommended).**
    - In Cloudflare, go to **Turnstile → Add site**. Add your github.io domain, and `localhost` for testing.
    - In Supabase, go to **Authentication → Attack Protection → CAPTCHA**. Choose **Turnstile** and paste the **secret key**.
    - In `config.js`, set `captcha: { provider: "turnstile", siteKey: "YOUR-SITE-KEY" },`.
    - After this, sign-up, login and password reset all show a quick robot check, usually invisible.
14. **Become admin safely.**
    - Open your app, sign up with your admin email, confirm the email and log in.
    - Go to **Profile → Settings → Sign-in and security → Turn on two-step sign-in**.
    - Scan the QR code with an authenticator app and enter the code.
    - Log out and back in, entering the code. The **Admin** page now works.
15. **Optional extras.**
    - **Account lockout (Team plan):**
      - run `supabase-lockout-hook.sql` in the SQL Editor
      - go to **Authentication → Hooks → Add hook → Password Verification Attempt**
      - choose Postgres, then `public.hook_password_verification_attempt`
    - **Search-log clean-up:**
      - go to **Integrations → Cron** and turn it on
      - run `select cron.schedule('purge-searches', '0 3 1 * *', 'select public.purge_old_searches()');`
    - **Backups:**
      - the Pro plan has daily backups
      - on the Free plan, export your data regularly from **Database → Backups**, or with the Supabase CLI
16. **Open your app** and hard-refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac). The Demo banner disappears.

**Free plan notes:** free projects pause after about a week with no activity. Open the Supabase dashboard to wake one up.

### Part 2B: Firebase instead (optional)

Supabase is recommended. The age, terms, photo-copy and two-step checks are enforced by the database only with Supabase. If you still want Firebase:
- Leave `supabase: null`.
- Paste your Firebase web config into `firebase:`.
- Turn on Email/Password sign-in.
- Add your github.io domain under Authorized domains.
- Create Firestore in Sydney.
- Publish `firestore.rules` with your admin email in `isAdmin()`.

---

## Part 3: How sign-up and login work, and how to test them

```
Sign up:  email + password ─▶ age check (18+) ─▶ agreements ─▶ profile ─▶ "Check your email"
                                                          (CAPTCHA here if turned on)
Confirm:  click the email link
Log in:   email + password (+ CAPTCHA) ─▶ 6-digit code if two-step is on ─▶ profile and agreements saved ─▶ welcome tour
```

What the database enforces, even if someone bypasses the app:

| Rule | How |
|---|---|
| Confirmed email before listing, ordering, messaging or reviewing | `verified()` checks `auth.users` |
| 18+ and current terms accepted before listing or ordering | `age_ok()` and `terms_ok()` |
| Only you can change your profile; only you (and admins) see your private details | Row Level Security policies |
| Two-step users must enter their code before changing anything or seeing private data | Restrictive `zz_mfa_*` policies and `mfa_ok()` |
| Admin = listed email + confirmed + logged in with two-step | `is_admin()` |
| Logged-out visitors can't read or write private tables | Table permissions for the `anon` role |
| Consent records and the audit log can't be edited or deleted | Permissions revoked |

**Test it yourself (5 minutes):**
1. Sign up with the password `password1234`. It's refused as too common. Then use a long phrase.
2. Enter a date of birth under 18. You're stopped, and nothing is saved.
3. Before you click the email link, try to log in. You're told to confirm your email first.
4. Log in with a wrong password 5 times. You're asked to wait. A wrong email gives exactly the same message.
5. Press "Forgot password" with an email that has no account. You get the same "If there's an account…" message.
6. Turn on two-step sign-in, log out, then log in. The app asks for the 6-digit code before anything loads.
7. In Supabase, open **Authentication → Users** and check that there is no password column you can read. Open **Table Editor → private_details**: there is no date of birth.

**Automated tests run on this version:**
- 77 marketplace and privacy database tests
- 38 sign-up and login security tests
- the password-lockout hook test
- full browser tests of sign-up, login, slow-down, two-step sign-in, password change, log out everywhere, privacy tools, photo protection, block and report

All passed. They were run against a local copy of the Supabase setup, not your live project, so do the 5-minute test above after setup.

---

## Part 4: Test the 10 pm barbecue (and everything else)

Use two devices, or a normal window plus a private/incognito window.

1. **Provider (Josh).**
   - Join and list **Marshmallows**: Buy / Sell → BBQ & party, $5 per packet, quantity 3, delivery $3, available now.
   - Also list a **Pressure washer**: Rent / Hire, $30/day, $50 deposit.
   - Also list **Lawn mowing**: Services, $40/hour.
   - Tick "I own these photos" when you add photos.
2. **Consumer (Mia).** Join, set your location, then search *"marshmallows near me"*.
   - Order 2 packets. Checkout shows $10.00 + $0.50 service fee = **$10.50**.
3. Hire the pressure washer for 2 days. Checkout shows **$63.00**, plus a $50 refundable deposit.
4. Search *"someone who can mow my lawn"* and book 2 hours. Checkout shows **$84.00**.
5. **Josh:** open **Activity → Providing**. You'll see 3 requests.
   - Accept the marshmallows, then mark them collected. Stock drops to 1.
   - Accept the washer, record the handover with a note, then record the return.
   - Accept the mowing, send a message, then mark the job done.
6. Both of you leave reviews. Mia can also try **Report a problem**, **Report this listing** and **Block this person**.
7. **Photo check:** Mia lists something using Josh's photo. Her listing goes to **Waiting for AAT review**.
8. Open **Admin** with your admin email, logged in with your code.
   - Revenue shows **$22.50**: $15 commission plus $7.50 service fees.
   - GMV shows **$150**.
   - The report and dispute appear, and Mia's listing appears under **Needs review**.

**Map view:** on Search, switch to **Map** and agree to load it. Suburb lookups use OpenStreetMap's free Nominatim service. That's fine for testing; swap it for a paid maps service before launch.

---

## Part 5: Install it on a phone as a web app (free, no app store)

This works as soon as Part 1 is done.
- **iPhone:** open your github.io address in **Safari**, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in **Chrome**, tap **⋮**, then **Install app** (or **Add to Home screen**).

AAT then opens full screen with its own icon. Updates appear the next time it's opened online.

---

## Part 6: Apple App Store (iPhone and iPad)

**You need:**
- a **Mac** with **Xcode 26 or newer** (free from the Mac App Store)
- **Node.js 22 or newer** from <https://nodejs.org>
- an **Apple Developer Program** membership (US$99 a year): <https://developer.apple.com/programs/>

Enrol as an **organisation** if you have a company. Apple then shows the company as the seller, which needs a D-U-N-S number.

Run these steps once, in **Terminal** on the Mac:

1. Download your repository: on GitHub, click **Code → Download ZIP**, then unzip it.
2. Edit the app details:
   - In `mobile/capacitor.config.json`, change `appId` to your own reverse domain, for example `au.com.yourcompany.aat`. **You can't change it after publishing.**
   - In `config.js`, make sure your Supabase keys, `selfHost: true` and `siteUrl` are set.
3. Build the iOS project:
   ```bash
   cd path/to/aat/mobile
   npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
   npm install -D @capacitor/assets
   npm run copy-web          # copies the app into www/ and downloads js/vendor/supabase.js
   npx cap add ios
   npm run icons             # makes every icon and splash size from assets/
   npx cap sync
   npx cap open ios          # opens Xcode
   ```
4. In Xcode:
   - Select **App** → **Signing & Capabilities**. Tick **Automatically manage signing** and choose your team.
   - Drag `mobile/ios-extras/PrivacyInfo.xcprivacy` into the **App** folder and tick the **App** target. This is Apple's required privacy manifest.
   - Choose a simulator or your iPhone and press **▶** to test.
5. In **App Store Connect** (<https://appstoreconnect.apple.com>), go to **Apps → + → New App**. Use the same bundle ID.
6. **App Privacy** (the "nutrition label"). Declare:
   - email, name, phone number, physical address, coarse location, photos, other user content and purchase history
   - all used for **App Functionality** and **linked to the user**
   - **no tracking**
7. **Age rating:** answer the questionnaire. AAT is a marketplace for adults with user-generated content, so choose the **18+** rating.
8. **Fill in the listing:**
   - Privacy Policy URL: `https://YOUR-USERNAME.github.io/aat/#privacy`
   - Support URL
   - Screenshots for 6.9-inch iPhone, and iPad if supported
9. **Demo account:** create one for Apple's reviewer and give its email and password in **App Review Information**. Don't turn two-step sign-in on for it.
10. Upload: in Xcode, go to **Product → Archive → Distribute App → App Store Connect**. Test with **TestFlight**, then **Submit for Review**.

**Apple rules AAT already meets:**
- in-app account deletion (Profile → Settings)
- report and block for user content, with published community rules
- no tracking
- the privacy manifest

**Watch out for:**
- **Guideline 4.2:** apps that are "just a website" can be rejected. Make sure the app works fully, and add phone features (camera, notifications) over time.
- **Selling physical goods and real-world services** must use normal card payments (Stripe), **not** Apple in-app purchase. That's correct for AAT.

**Each update:** run `npm run copy-web && npx cap sync` in `mobile`, raise the version and build number in Xcode, then Archive again.

---

## Part 7: Google Play (Android)

**You need:**
- **Android Studio** (Otter 2025.2.1 or newer) from <https://developer.android.com/studio>, on Windows, Mac or Linux
- **Node.js 22+**
- a **Google Play Console** account (US$25 once): <https://play.google.com/console>

1. Do Part 6 steps 1–2. Then, in `mobile`:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
   npm install -D @capacitor/assets
   npm run copy-web
   npx cap add android
   npm run icons
   npx cap sync
   npx cap open android      # opens Android Studio
   ```
2. In Android Studio, press **▶** to test on an emulator or your phone.
3. Make the upload file:
   - Go to **Build → Generate Signed App Bundle → Android App Bundle**.
   - Create a new **upload key** and **back it up safely**. You need it for every update.
4. In Play Console, go to **Create app**, then fill in **App content**:
   - **Privacy policy:** `https://YOUR-USERNAME.github.io/aat/#privacy`
   - **Data safety:** collected data is email, name, phone, address, approximate location, photos, in-app messages and purchase history. Mark all of it for App functionality, **encrypted in transit**, and **users can request deletion**. Nothing is shared for advertising.
   - **Account deletion URL:** `https://YOUR-USERNAME.github.io/aat/#delete-account`
   - **Content rating:** answer the questionnaire. It has user-generated content and lets users interact.
   - **Target audience:** 18 and over.
5. **New personal accounts must run a closed test first.** At least **12 testers** must stay opted in for **14 days in a row** before you can apply for production. Organisation accounts don't have this rule. Start recruiting testers early.
6. Upload the `.aab` file to **Testing → Closed testing**, then later to **Production**, and send it for review.

**Each update:** run `npm run copy-web && npx cap sync`, raise `versionCode` and `versionName` in `android/app/build.gradle`, then build a new signed bundle.

---

## Part 8: Legal and privacy checklist before launch

These pages are templates written for an Australian marketplace. **They're not legal advice.** Ticking these boxes lowers risk but doesn't remove it.

- [ ] **Replace every `[bracketed]` value** in `config.js` → `legal`: company name, ABN, address, and the privacy, support and copyright emails. The same text is in the Word and Markdown copies in the package's `8 Legal documents` folder.
- [ ] **Lawyer review** of the Terms, Privacy Policy, Community rules and Copyright policy. Ask about:
  - Australian Consumer Law guarantees, and marketplace-operator liability
  - the Privacy Act and the Australian Privacy Principles
  - the Spam Act
  - your insurance cover
  - GDPR, if you'll have users in Europe
- [ ] **Business registration:** company and ABN, GST registration once turnover reaches $75,000, and public liability insurance.
- [ ] **Payments:** Stripe Connect handles provider identity checks and payouts. Don't hold customers' money yourself.
- [ ] **Marketing emails** go only to people who opted in. Every one must include your business name and contact details, plus a one-click unsubscribe link: `https://YOUR-USERNAME.github.io/aat/#unsubscribe`. Order and safety emails don't need it.
- [ ] **When you change the Terms:**
  1. Edit the text in `js/legal.js`.
  2. Set a new date in `config.js` → `legal.termsVersion` **and** in `current_terms_version()` in `supabase.sql`, then run the SQL again.
  3. Everyone sees "We've updated our terms" and must press **I agree** before continuing. Their acceptance is recorded.
- [ ] **Data breach plan:** if a breach is likely to cause serious harm, notify the OAIC and the people affected under the Notifiable Data Breaches scheme. Write down who does what.
- [ ] **Keep** the `consents` table and order records. Orders and payments must be kept for 7 years for tax.
- [ ] **Don't add** session replay, heatmaps, keystroke logging, advertising pixels or third-party analytics without updating the Privacy Policy and asking for consent. Recording what people type can breach surveillance and wiretapping laws.
- [ ] **Age:** the check is self-declared. Before large payouts, let Stripe verify providers' identity.
- [ ] **Photos and copyright:** act quickly on reports through **Admin → Reports**. Keep the audit log.

---

## Changing things

| To change… | Edit |
|---|---|
| Fees | `commissionRate`, `serviceFeeRate`, `minServiceFeeCents` in `config.js` **and** `cr`, `sr`, `min_fee` in `orders_validate()` in `supabase.sql`, then run the SQL again |
| Admin people | `adminEmails` in `config.js` **and** `is_admin()` in `supabase.sql` (run it again). Each admin must turn on two-step sign-in. |
| Terms version | `legal.termsVersion` in `config.js` **and** `current_terms_version()` in `supabase.sql` |
| Legal wording | `js/legal.js` (and the copies in `8 Legal documents`) |
| Minimum age | `legal.minAge` in `config.js` and the legal text |
| CAPTCHA | `captcha` in `config.js`, plus the secret key in Supabase |
| Categories | `CATS` at the top of `js/core.js` |
| Popular searches, map centre, tagline | `config.js` |

## Troubleshooting

| Problem | Fix |
|---|---|
| Blank page or stuck on "Loading AAT…" | A folder didn't upload. Check that `js/app.js` and `js/security.js` exist. Hard-refresh. |
| Demo banner still showing | `config.js` still says `supabase: null`, or your browser cached the old version. Hard-refresh. |
| "Please confirm your email first" | Open the link in the confirmation email (check spam), then log in. |
| Confirmation or reset link opens the wrong page | Part 2, step 7: set the Site URL and Redirect URLs. |
| "Please complete the robot check" never goes away | The Turnstile site key or domain is wrong (step 13), or the secret key in Supabase doesn't match it. |
| "Not allowed…" when posting or ordering | Run `supabase.sql` again. Otherwise the account is suspended, the email isn't confirmed, or two-step sign-in is on and the code wasn't entered. |
| Admin page shows "Turn on two-step sign-in" | Do Part 2, step 14. |
| An admin or member lost their phone (two-step) | Check who they are first: reply to their account email and ask questions only they can answer. Then, in **SQL Editor**, run `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'their@email.com');` and ask them to turn it on again. |
| Locked out after wrong passwords | Wait 15 minutes, or use "Forgot password". |
| "The fees don't match…" | Fees in `config.js` differ from `orders_validate()` in `supabase.sql`. |
| No Admin link | Your login email isn't in `adminEmails`. |
| "We've updated our terms" appears for everyone | The terms version changed in `config.js` but not in `supabase.sql` (or the other way round). |
| Map doesn't show | You chose not to load it, there's no internet, or a network blocks OpenStreetMap. Use List view. |
| Phone app: `npx cap` fails | Use Node 22+, then run `npm install` in `mobile` first. |

---

## What's simulated, and what comes next

**Before launch (Phase 1 completion)**
- **Stripe Connect** for real card payments, provider onboarding and payouts, refunds and deposit holds. This needs a small server, such as Supabase Edge Functions.
- SMS mobile verification, and server-side search (PostGIS) once there are thousands of listings.
- Push notifications. Move photos into Supabase Storage.
- Lawyer review of the legal templates (Part 8).

**Phase 2**
- AI listing creation from a photo, and AI search
- Instant booking, advanced calendars and real deposit handling
- Saved searches, favourites, referrals, ID verification and third-party delivery

**Phase 3**
- Business accounts, promoted listings and subscriptions
- Insurance and international expansion

See the **AAT SRS** for the full requirements, and the **Security and Launch** document for the login rules, data rules, threat map and launch checklist.
