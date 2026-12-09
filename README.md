# AAT: Anything Anywhere Anytime

**Whatever you need, find it nearby.**

AAT is a location-based, peer-to-peer marketplace. One account lets anyone be both a **provider** and a **consumer** across three transaction types:

| Type | What happens | Pricing |
|---|---|---|
| **Rent / Hire** | Borrow an item for a set period and give it back | per hour, day or week, plus an optional refundable deposit |
| **Buy / Sell** | Buy products and consumables outright, from marshmallows to furniture | per item or unit, with stock quantities |
| **Services** | Book someone to do a job: mowing, cleaning, moving, assembly | per hour or fixed price per job |

There is no Give / Share: every listing has a price.

**Fees** are shown before checkout:
- **Provider commission: 10%**, deducted from the provider's payout.
- **Consumer service fee: 5%**, added to what the consumer pays.

For example, hiring a pressure washer for 2 days at $30/day: the consumer pays **$63**, the provider receives **$54**, and AAT earns **$9**.

> **This is a test version.** Payments, payouts and deposits are *simulated*: no real money moves. Everything else works for real, including accounts, listings, search, bookings, messaging, reviews and the admin dashboard.

## What the test version does

**Home**
- Search bar that understands plain English, for example "marshmallows near me", "someone who can mow my lawn" or "a high chair within 5 km"
- Your location and a distance selector
- Rows for Available Now, popular categories, near you, recently listed and recommended
- Popular searches

**Search**
- Distance from 1 to 50 km
- Type: Hire, Buy or Services
- Available now / today
- Category, price range, condition, provider rating, collection and delivery
- Sort by best match, nearest, price or newest
- **List or Map view**. Pins are approximate and never show an exact address.

**List something**
- Steps: type → photos → details → price → availability → collection/delivery → location
- Consumables get extra fields: best-before date, sealed packaging, allergens and storage
- Rentals have a deposit option. Services have a travel radius. Deliveries have a fee, a radius and a minimum order.
- An "I'm available right now" switch

**Checkout**
- Choose a quantity (checked against stock), rental dates and times (checked against existing bookings), or a service time and hours
- Choose collection or delivery
- Full fee breakdown before you send anything

**Order flow**
- The provider accepts or declines, which confirms availability before payment.
- Rentals: the provider records handover with a condition note and photo, then records the return (with an overdue warning if it's late).
- Purchases: the provider marks the order collected or delivered. Services: the provider marks the job done.
- Either side can cancel, refund or report a problem.

**Activity**
- One place for everything, switchable between *Buying & booking* and *Providing*
- Filters for needs action, in progress, completed and cancelled
- In-app messages on every order
- A badge and alerts when a request arrives

**Reviews**
- Both sides rate each other, but only after a completed transaction

**Profile**
- Details, including business accounts with an ABN
- Verification status, saved addresses, your listings, earnings, full transaction history, reviews and settings

**Admin dashboard**
- KPIs: AAT revenue, GMV, average transaction, users, active providers, search success rate, search-to-transaction conversion, cancellation rate, dispute rate and repeat customers
- Revenue by transaction type
- Searches with no results, which show supply gaps
- Suspend or reinstate users, remove or restore listings, view all transactions, refund, resolve disputes
- Search log and an audit log of every admin action

## Files

| File | What it does |
|---|---|
| `index.html` | Page layout and design |
| `config.js` | **Your settings**: name, fees, admin emails, Firebase keys |
| `js/app.js` | Start-up, navigation, live data |
| `js/browse.js` | Home, search, map, listing page, checkout |
| `js/list.js` | Create and edit listings |
| `js/activity.js` | Orders, bookings, messages, reviews, disputes |
| `js/profile.js` | Sign-up, log-in, profile |
| `js/admin.js` | Admin dashboard |
| `js/core.js` | Fees, location, search engine, shared helpers |
| `js/store.js` | Saves data in the browser (demo) or in Firebase (live) |
| `firestore.rules` | Security rules for the live database |

---

## Part 1: Put it on GitHub (about 10 minutes)

*If you already uploaded the earlier test app, the steps are the same. Delete the old files first (`app.js`, `backend.js`), then upload these.*

1. Sign in at <https://github.com>. If you don't have an account, create a free one.
2. Click **+ → New repository**.
   - Name it `aat`.
   - Choose **Public**.
   - Click **Create repository**.
3. Click **"uploading an existing file"**.
   - Drag in **everything inside the unzipped folder**: `index.html`, `config.js`, `firestore.rules`, `README.md` and the **`js` folder**. Dragging the `js` folder keeps it as a folder.
   - Click **Commit changes**.
   - Then check that the repository shows a `js` folder with 8 files in it.
4. Go to **Settings → Pages**.
   - Set *Source* to **Deploy from a branch**.
   - Set *Branch* to **main** and **/ (root)**.
   - Click **Save**.
5. After 1–2 minutes your app is live at `https://YOUR-USERNAME.github.io/aat/`.

The app opens in **Demo mode**. Everything works, but data stays in each person's own browser. Do Part 2 so testers share one marketplace.

---

## Part 2: Go live with shared accounts (Firebase, free, about 15 minutes)

1. Go to <https://console.firebase.google.com>.
   - Click **Create a project** and name it `aat`.
   - Analytics is optional.
2. On the project home, click the **web icon `</>`**.
   - Name the app `aat-web`.
   - Click **Register app**.
   - Firebase shows a `firebaseConfig = { ... }` block. Keep that page open.
3. In GitHub, open `config.js` and click the **pencil** to edit it.
   - Replace `firebase: null` with your values:
     ```js
     firebase: {
       apiKey: "AIza...",
       authDomain: "aat-xxxx.firebaseapp.com",
       projectId: "aat-xxxx",
       storageBucket: "aat-xxxx.appspot.com",
       messagingSenderId: "1234567890",
       appId: "1:1234567890:web:abc123"
     }
     ```
   - Set `adminEmails: ["your@email.com"]` to the email you'll sign up with.
   - Click **Commit changes**.
   - *These keys are designed to be public. The security rules protect the data.*
4. In Firebase, turn on email sign-up.
   - Go to **Build → Authentication → Get started → Sign-in method**.
   - Choose **Email/Password**, switch on **Enable**, and click **Save**.
5. Allow your web address.
   - Go to **Authentication → Settings → Authorized domains → Add domain**.
   - Enter `YOUR-USERNAME.github.io`.
6. Create the database.
   - Go to **Build → Firestore Database → Create database**.
   - Location: **australia-southeast1 (Sydney)**.
   - Choose **Start in production mode**, then click **Create**.
7. Add the security rules.
   - Open the **Rules** tab and delete what's there.
   - Paste all of `firestore.rules`.
   - In `isAdmin()`, replace `you@example.com` with your admin email.
   - Click **Publish**.
8. Open your app and hard-refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac). The Demo banner disappears. Everyone now shares one marketplace.

The free Firebase plan covers about 50,000 reads and 20,000 writes a day, which is plenty for testing.

**Login rule:** in live mode, every new account gets a verification email. Each person must click that link before they can list, order, message or review. The security rules enforce this.

---

## Part 3: Test the 10 pm barbecue (and everything else)

Use two devices, or a normal window plus a private/incognito window.

1. **Provider (Josh).**
   - Join and list **Marshmallows**: Buy / Sell → BBQ & party, $5 per packet, quantity 3, delivery $3, available now.
   - Also list a **Pressure washer**: Rent / Hire, $30/day, $50 deposit.
   - Also list **Lawn mowing**: Services, $40/hour.
2. **Consumer (Mia).** Join, set your location, then search *"marshmallows near me"*.
   - Order 2 packets. Checkout shows $10.00 + $0.50 service fee = **$10.50**.
3. Hire the pressure washer for 2 days. Checkout shows **$63.00**, plus a $50 refundable deposit.
4. Search *"someone who can mow my lawn"* and book 2 hours. Checkout shows **$84.00**.
5. **Josh:** open **Activity → Providing**. You'll see 3 requests.
   - Accept the marshmallows, then mark them collected. Stock drops to 1.
   - Accept the washer, record the handover with a note, then record the return.
   - Accept the mowing, send a message, then mark the job done.
6. Both of you leave reviews. Mia can also try **Report a problem**.
7. Open **Admin** with your admin email.
   - Revenue shows **$22.50**: $15 commission plus $7.50 service fees.
   - GMV shows **$150**.
   - The dispute appears under Disputes.

**Map view:** on Search, switch to **Map**. The map uses OpenStreetMap, so it needs internet. Suburb lookups use OpenStreetMap's free Nominatim service. That service is fine for testing, but swap it for Google Maps or Mapbox before launch.

---

## Changing things

| To change… | Edit |
|---|---|
| Fees | `commissionRate`, `serviceFeeRate`, `minServiceFeeCents` in `config.js` **and** the numbers in `fees()` in `firestore.rules`, then re-publish the rules |
| Admin people | `adminEmails` in `config.js` **and** `isAdmin()` in `firestore.rules` |
| Categories | `CATS` at the top of `js/core.js` (`consumable: true` adds the food-safety fields; `service: true` shows it under Services) |
| Popular searches, default map centre, tagline | `config.js` |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Blank page or stuck on "Loading AAT…" | The `js` folder didn't upload as a folder. Make sure `js/app.js` exists in the repository. |
| Demo banner still showing | `config.js` still says `firebase: null`, or your browser cached the old version. Hard-refresh. |
| "auth/unauthorized-domain" | Part 2, step 5. |
| "Not allowed…" when posting or ordering | Rules not published (Part 2, step 7), fees in the rules don't match `config.js`, or the account is suspended. |
| No Admin link | Your login email isn't in `adminEmails`. |
| "Please verify your email first" | Open the link in the verification email (check spam), then try again. Profile › Details › Resend sends it again. |
| Map doesn't show | No internet, or a network blocks OpenStreetMap. Use List view. |

---

## What's simulated, and what comes next (from the AAT brief)

**Before launch (Phase 1 completion)**
- **Stripe Connect** for real card payments, provider onboarding and payouts, refunds and deposit holds. This needs a small server, such as Firebase Cloud Functions or Node.js.
- SMS mobile verification. Server-side search (PostGIS or Elasticsearch) once there are thousands of listings.
- Push notifications, image storage (photos move out of the database into cloud storage), and terms and privacy documents.

**Phase 2**
- AI listing creation from a photo, and AI search
- Instant booking, advanced availability calendars and real deposit handling
- Saved searches, favourites, referrals, ID verification and third-party delivery

**Phase 3**
- iOS and Android apps (React Native or Flutter)
- Business accounts, promoted listings and subscriptions
- Insurance and international expansion

See the **AAT SRS** for the full requirements, business rules and acceptance criteria.
