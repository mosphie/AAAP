# AAAP: post anything, pick it up or get it delivered

AAAP is a community marketplace. Anyone can register a profile and post an item with a price, or list it for free. Buyers choose **pickup** or **delivery** at checkout. The app keeps a **10% commission** on each sale, taken from the seller's payout.

This is a test version. Payments are simulated and no real money moves. Everything else works, including accounts, profiles, listings with photos, orders, seller accept/decline and the commission tracking page.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The page layout and design |
| `app.js` | The app: browsing, posting, checkout, accounts, earnings |
| `backend.js` | Saves data, either in the browser (demo) or in Firebase (live) |
| `config.js` | **Your settings**: app name, commission %, admin email, Firebase keys |
| `firestore.rules` | Security rules for the live database |
| `README.md` | This guide |

---

## Part 1: Put it on GitHub (about 10 minutes, no coding)

1. **Create a GitHub account** at <https://github.com/signup> (free). Skip this step if you already have one.
2. **Create a repository.** Click the **+** in the top-right corner and choose **New repository**.
   - Repository name: `aaap`
   - Choose **Public**. Free GitHub Pages hosting needs a public repository.
   - Leave every "Add…" box unticked.
   - Click **Create repository**.
3. **Upload the files.** On the new empty repository page, click the link **"uploading an existing file"**.
   - Drag in all six files: `index.html`, `app.js`, `backend.js`, `config.js`, `firestore.rules`, `README.md`.
   - Upload the files themselves, not the folder that holds them.
   - Scroll down and click **Commit changes**.
4. **Turn on GitHub Pages.** In the repository, open **Settings**, then **Pages** in the left menu.
   - Under *Build and deployment*, set **Source** to **Deploy from a branch**.
   - Set **Branch** to **main** and the folder to **/ (root)**, then click **Save**.
5. **Open your app.** Wait 1–2 minutes and refresh the Pages screen. Your link appears at the top:
   `https://YOUR-USERNAME.github.io/aaap/`

You'll see an orange **Demo mode** banner. The app works fully, but each person's data stays in their own browser, so testers can't see each other's items yet. Part 2 fixes that.

---

## Part 2: Go live with shared accounts (Firebase, free, about 15 minutes)

Firebase is Google's free backend service. It stores the accounts, profiles, listings and orders so everyone sees the same marketplace.

1. **Create a Firebase project.** Go to <https://console.firebase.google.com> and sign in with a Google account.
   - Click **Create a project** and name it `aaap`.
   - Google Analytics is optional. You can switch it off.
   - Click **Create project**.
2. **Register a web app.** On the project overview, click the **web icon `</>`**.
   - Nickname: `aaap-web`.
   - Don't tick Firebase Hosting.
   - Click **Register app**.
   - Firebase shows a block of code with `const firebaseConfig = { apiKey: ..., authDomain: ..., ... }`. Keep that page open.
3. **Paste the keys into `config.js`.** In your GitHub repository, click `config.js`, then the **pencil icon** (Edit).
   - Replace `firebase: null` with your values:
     ```js
     firebase: {
       apiKey: "AIza...",
       authDomain: "aaap-xxxx.firebaseapp.com",
       projectId: "aaap-xxxx",
       storageBucket: "aaap-xxxx.appspot.com",
       messagingSenderId: "1234567890",
       appId: "1:1234567890:web:abc123"
     }
     ```
   - Change `adminEmails: ["you@example.com"]` to the email you will register with. That account sees the **Earnings** page.
   - Click **Commit changes**.
   - *These Firebase keys are meant to be public. Your data is protected by the security rules in step 6, not by hiding the keys.*
4. **Turn on email sign-up.** In Firebase, go to **Build → Authentication → Get started**, then the **Sign-in method** tab.
   - Click **Email/Password**, switch on the first toggle, and click **Save**.
5. **Allow your GitHub address.** Still in Authentication, open the **Settings** tab, then **Authorized domains**.
   - Click **Add domain** and enter `YOUR-USERNAME.github.io`.
6. **Create the database and add security.** Go to **Build → Firestore Database → Create database**.
   - Location: `australia-southeast1 (Sydney)`, or the region closest to your users.
   - Choose **Start in production mode**, then click **Create**.
   - Open the **Rules** tab and delete everything in it.
   - Paste the whole contents of `firestore.rules` from this folder.
   - Replace `you@example.com` with your admin email.
   - Click **Publish**.
7. **Reload your app** at `https://YOUR-USERNAME.github.io/aaap/`. Press Ctrl+Shift+R (Cmd+Shift+R on a Mac) to skip the cache. The Demo banner should be gone. Everyone who opens the link now shares one marketplace.

The free Firebase plan allows about 50,000 reads and 20,000 writes per day, which is plenty for testing.

---

## Part 3: Test the full flow

Open the app in two places, for example your phone and your laptop, or a normal window and a private/incognito window.

1. **Window A: register as a seller.** Click **Join free** and fill in your name, suburb and phone.
2. **Post an item.** Click **+ Post an item**.
   - Add a photo, a title and a price (say $50).
   - Tick **Pickup** and **Delivery**, and set a delivery fee of $10.
   - The form shows "You receive $45.00 after $5.00 fee".
3. **Window B: register as a buyer.** Open the item and choose **Delivery**. The total shows $60.00. Place the order.
4. **Window A: confirm the sale.** Go to **My account → Sales** and click **Accept**. The buyer can now see your phone number. Then click **Mark as handed over**.
5. **Check your commission.** Log in with your admin email and open **Earnings**. It shows $5.00 commission earned.

Other things to try:
- search
- category chips
- **Free** items
- **Delivery available** filter
- cancelling an order, which puts the item back on the market
- editing your profile

---

## Changing things

| To change… | Edit |
|---|---|
| App name or tagline | `appName` / `tagline` in `config.js` |
| Commission percentage | `commissionRate` in `config.js` **and** the `0.10` in `firestore.rules` (then re-publish the rules) |
| Currency | `currency` / `locale` in `config.js` (e.g. `"USD"`, `"en-US"`) |
| Who sees Earnings | `adminEmails` in `config.js` **and** `isAdmin()` in `firestore.rules` |
| Categories | the `CATS` list at the top of `app.js` |

After editing on GitHub, wait about a minute and hard-refresh.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Page shows 404 | Wait 2 minutes. Check that `index.html` is at the top level of the repository, not inside a folder. |
| Demo banner still showing after Part 2 | `config.js` still has `firebase: null`, or the browser is using an old copy. Hard-refresh. |
| "Email/password sign-in isn't switched on" | Part 2, step 4. |
| Sign-up fails with "auth/unauthorized-domain" | Part 2, step 5. Add `YOUR-USERNAME.github.io`. |
| "The database refused this" | Part 2, step 6. Rules not published, or the commission % doesn't match `config.js`. |
| Earnings link missing | Your login email isn't in `adminEmails`. |

---

## Road to a real launch (later)

This test version is designed to grow into the real app. These are the main pieces still to add:

1. **Real payments and automatic commission.** Use **Stripe Connect**, the standard tool for marketplaces. Buyers pay by card. Stripe holds the money, sends the seller their share and keeps your commission automatically. This needs a small server, such as Firebase Cloud Functions on the pay-as-you-go plan.
2. **Delivery.** Today the seller delivers and sets a fee. Later you could add your own drivers, or connect a courier service and get a delivery quote by distance.
3. **Trust and safety.** Add email or phone verification, ratings and reviews, a report-listing button, an admin moderation screen, and a list of banned items.
4. **Phone apps.** Wrap this web app with **Capacitor** to publish to the Apple App Store and Google Play. Alternatively, rebuild it in React Native or Flutter.
5. **Business and legal.** You'll need terms of service, a privacy policy, an ABN, and GST handling on your commission once you pass the registration threshold. Check with an accountant.
