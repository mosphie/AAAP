// Legal pages (templates), the summaries shown at sign-up, and the first-visit privacy notice.
// These are TEMPLATES written for an Australian marketplace that may also serve people in the EU/UK.
// They are not legal advice: have an Australian lawyer review them before launch.
import { cfg, $, esc, go } from "./core.js";

const L = () => ({ companyName: "[AAT Pty Ltd]", abn: "[ABN]", address: "[address]", privacyEmail: "[privacy email]",
  supportEmail: "[support email]", copyrightEmail: "[copyright email]", governingLaw: "New South Wales, Australia", minAge: 18,
  termsVersion: "2026-12-10", ...(cfg.legal || {}) });

// Short versions shown at sign-up. Each must be accepted separately (no pre-ticked boxes).
export const AGREEMENTS = [
  { id: "terms", title: "Terms of Use", required: true, page: "terms", points: [
    "AAT is a marketplace. Each sale, hire or service is a contract between the provider and the customer.",
    "You must be 18 or older and give true details.",
    "AAT charges a provider commission and a customer service fee, always shown before you pay.",
    "AAT may review messages, photos and condition records to resolve disputes, prevent fraud and keep people safe.",
    "Your rights under the Australian Consumer Law are not excluded." ] },
  { id: "privacy", title: "Privacy Policy and collection notice", required: true, page: "privacy", points: [
    "We collect only what the marketplace needs: your email, name, suburb, mobile and what you list, buy and say in orders.",
    "We never sell your data, never record your keystrokes or screen, and use no advertising trackers.",
    "Your exact address and phone are shared only with the other person in an accepted order.",
    "You can download or delete your data at any time from Profile › Settings." ] },
  { id: "community", title: "Community, safety and prohibited items rules", required: true, page: "community", points: [
    "List only things you own or may offer, and only photos you took or may use.",
    "No alcohol, tobacco or vapes, medicines, weapons, recalled or unsafe goods, or home-cooked food.",
    "Keep payments inside AAT. Meet in safe places. Report anything suspicious." ] },
  { id: "marketing", title: "News and offers by email", required: false, page: "privacy", points: [
    "Occasional emails about AAT. Unsubscribe any time. You can use AAT without this." ] },
];

const page = (title, updated, body) => `<section class="page legal"><h1>${esc(title)}</h1>
  <p class="muted">Version ${esc(L().termsVersion)} · ${esc(L().companyName)} (ABN ${esc(L().abn)})</p>
  <p class="tmpl"><b>Template.</b> This page is a starting point written for the AAT test app. It is not legal advice. Have an Australian lawyer review it, and fill in every [bracketed] detail in config.js, before AAT launches.</p>
  ${body}
  <p class="muted small">Questions: ${esc(L().supportEmail)} · Privacy: ${esc(L().privacyEmail)}</p>
  <nav class="pills" aria-label="Legal pages"><a class="btn small" href="#terms">Terms</a><a class="btn small" href="#privacy">Privacy</a><a class="btn small" href="#community">Community rules</a><a class="btn small" href="#copyright">Copyright</a><a class="btn small" href="#cookies">Storage and tracking</a><a class="btn small" href="#delete-account">Delete account</a></nav></section>`;

export function renderLegal(which) {
  const l = L();
  const pages = {
    terms: () => page("Terms of Use", l.termsVersion, `
      <h2>1. About AAT</h2><p>AAT (Anything Anywhere Anytime) is an online marketplace run by ${esc(l.companyName)}. It lets people list items to hire, products to sell and services to book, and lets other people find and pay for them. AAT is not the seller, lender or service provider. Each transaction is a contract between the provider and the customer.</p>
      <h2>2. Who can use AAT</h2><ul><li>You must be at least ${esc(l.minAge)} years old.</li><li>You must give true, current details and keep your login private.</li><li>One person, one account. Businesses must give their business name and ABN.</li><li>We may suspend or close accounts that break these terms, put others at risk, or that we must close by law.</li></ul>
      <h2>3. Fees</h2><ul><li>Providers pay a commission on each completed transaction. Customers pay a service fee. Both are shown before you confirm.</li><li>The total price, including delivery and fees, is shown before you pay. There are no hidden charges.</li><li>We may change fees with at least 30 days' notice. Changes don't affect orders already accepted.</li></ul>
      <h2>4. Listings</h2><ul><li>You must own, or have the right to offer, what you list, and describe it honestly, including its condition and any faults.</li><li>Consumables must be safe, within date, correctly labelled for allergens and legal to sell. Services that need a licence, insurance or check must only be offered by people who hold them.</li><li>You keep ownership of your photos and words. You give AAT a non-exclusive, royalty-free licence to show them on AAT and in AAT's promotion of your listing, while it is listed and for a reasonable time after.</li><li>We may remove listings that break the rules, without notice.</li></ul>
      <h2>5. Orders, hire and services</h2><ul><li>A request is only binding once the provider accepts it.</li><li>Providers must fulfil accepted orders as described. Customers must collect, return and pay as agreed.</li><li>Hired items must be returned on time and in the same condition, apart from fair wear. Deposits and late fees work as shown on the listing.</li><li>Cancellations and refunds follow the policy shown at checkout and in the Help Centre.</li></ul>
      <h2>6. Messages, records and monitoring</h2><p>Messages between you and the other person in an order are stored by AAT. By using AAT you agree that AAT staff may read messages, photos, condition records and order details, but only to resolve disputes, investigate reports of fraud or harm, keep the marketplace safe, or meet legal obligations. AAT does not record your keystrokes, screen or sessions, and does not listen to calls.</p>
      <h2>7. Australian Consumer Law</h2><p>Our services come with guarantees that cannot be excluded under the Australian Consumer Law. Nothing in these terms excludes, restricts or changes any right or remedy you have under that law or any other law that cannot be excluded.</p>
      <h2>8. Our responsibility</h2><ul><li>AAT checks some information, but does not inspect items, guarantee listings, or supervise transactions, meetings or services.</li><li>To the extent the law allows, AAT is not liable for loss caused by another user, or for indirect or consequential loss. Where the law allows us to limit our liability, it is limited to the fees AAT received for the transaction concerned, or to supplying the service again.</li><li>You are responsible for loss you cause by breaking these terms or the law.</li></ul>
      <h2>9. Disputes</h2><p>Use <b>Report a problem</b> on the order first. AAT will review the evidence and may refund, release payment or take action on accounts. If you are not satisfied, contact ${esc(l.supportEmail)}. You may also contact your state or territory consumer protection agency.</p>
      <h2>10. Changes and law</h2><p>We may update these terms. If we do, we'll show you the new version and ask you to accept it before you continue using AAT. These terms are governed by the law of ${esc(l.governingLaw)}.</p>`),
    privacy: () => page("Privacy Policy", l.termsVersion, `
      <p>This policy explains how ${esc(l.companyName)} handles personal information under the <i>Privacy Act 1988</i> (Cth) and the Australian Privacy Principles, and, for people in the EU or UK, the General Data Protection Regulation (GDPR).</p>
      <h2>What we collect</h2><ul><li><b>Account:</b> email, password (stored only as a secure hash by our sign-in provider), display name, suburb, postcode, mobile, optional bio, business name and ABN.</li><li><b>Age:</b> confirmation that you are ${esc(l.minAge)} or older. We check your date of birth on your device and do not store it.</li><li><b>Marketplace:</b> listings, photos, orders, delivery addresses you enter, messages, reviews and reports.</li><li><b>Consents:</b> which terms you accepted, which version, and when.</li><li><b>Search:</b> the words you search for, without your name unless you allow anonymous analytics to be linked to your account.</li></ul>
      <h2>What we never do</h2><ul><li>We do not sell personal information.</li><li>We do not use advertising trackers, third-party analytics, or session replay, keystroke or screen-recording tools.</li><li>We do not store your IP address in AAT's own database. Our hosting and sign-in providers keep standard security logs that include IP addresses, for a limited time.</li><li>We remove hidden location (EXIF/GPS) data from every photo you upload.</li></ul>
      <h2>How we keep it safe</h2><ul><li>All connections use HTTPS encryption.</li><li>Passwords are stored only as a one-way hash by our sign-in provider. AAT staff can't see them.</li><li>Database rules (row-level security) let each person reach only their own private details, and let admins in only after two-step sign-in.</li><li>You can turn on two-step sign-in with an authenticator app, and log out of all devices, in Profile › Settings.</li><li>Repeated wrong passwords slow down further attempts. If we learn of a data breach likely to cause serious harm, we will tell you and the OAIC as the Notifiable Data Breaches scheme requires.</li></ul>
      <h2>Why we use it (and our lawful bases under GDPR)</h2><ul><li>To run your account and transactions: performance of our contract with you.</li><li>To keep people safe, prevent fraud and resolve disputes: our legitimate interests, and legal obligations.</li><li>To keep tax and transaction records for 7 years: legal obligation.</li><li>To send news and offers: only with your consent, which you can withdraw any time.</li></ul>
      <h2>Who sees it</h2><ul><li><b>Other users:</b> your display name, suburb, ratings, reviews and listings. Your mobile and needed address are shared only with the other person in an accepted order.</li><li><b>Service providers:</b> hosting and database (Supabase), web hosting (GitHub Pages), maps (OpenStreetMap, only if you open the map or look up a suburb), a robot check on sign-up and login (Cloudflare Turnstile, if switched on), and, before launch, payments (Stripe). They process data for us under contract.</li><li><b>Authorities:</b> when the law requires it.</li></ul>
      <h2>Overseas</h2><p>Our database is hosted in Australia (Sydney). Some providers may process data in other countries, including the United States. We use providers with appropriate safeguards.</p>
      <h2>How long we keep it</h2><ul><li>Account and listings: until you delete your account.</li><li>Orders, payments and related messages: 7 years, for tax and dispute purposes. When you delete your account they are kept with your name removed.</li><li>Consent records: as long as needed to show what you agreed to.</li><li>Search log: 24 months, then summarised.</li></ul>
      <h2>Your rights</h2><ul><li><b>Access and portability:</b> download your data from Profile › Settings › Privacy.</li><li><b>Correction:</b> edit your details in Profile.</li><li><b>Deletion:</b> delete your account from Profile › Settings › Privacy, once you have no open orders.</li><li><b>Withdraw consent:</b> turn off emails or analytics in Profile › Settings › Privacy.</li><li><b>Complain:</b> contact ${esc(l.privacyEmail)}. We reply within 30 days. You can also complain to the Office of the Australian Information Commissioner (oaic.gov.au), or, in the EU/UK, your local data protection authority.</li></ul>
      <h2>Data breaches</h2><p>If a breach is likely to cause you serious harm, we will tell you and the OAIC as required by the Notifiable Data Breaches scheme (and the relevant authority within 72 hours where GDPR applies).</p>`),
    community: () => page("Community, safety and prohibited items rules", l.termsVersion, `
      <h2>Be honest</h2><ul><li>Describe items, condition and faults truthfully. Use your own photos, or photos you have permission to use.</li><li>Don't create fake accounts, fake reviews or fake listings.</li></ul>
      <h2>Keep it inside AAT</h2><ul><li>Pay and get paid only through AAT. Requests to pay by bank transfer, gift cards or crypto are a common scam: report them.</li></ul>
      <h2>Stay safe</h2><ul><li>Meet in a public, well-lit place when you can, or have someone with you. Tell a friend where you're going.</li><li>Check items before you accept them, and record condition at handover.</li><li>If anyone threatens you or you feel unsafe, leave and call 000 in an emergency.</li></ul>
      <h2>Prohibited items and services</h2><ul><li>Alcohol, tobacco, vapes and e-cigarettes, and drugs or drug equipment</li><li>Medicines (prescription or over the counter), supplements making health claims, and medical devices that need approval</li><li>Weapons, ammunition, explosives, fireworks and laser pointers</li><li>Stolen goods, counterfeits, and items that infringe copyright or trademarks</li><li>Recalled or unsafe products, including recalled baby products</li><li>Home-cooked or home-prepared food, raw meat and seafood, opened food, and food past its use-by date</li><li>Animals, adult content and services, gambling, and anything illegal to sell where you are</li><li>Services that need a licence (for example electrical or gas work) unless you hold it and AAT has verified it</li></ul>
      <h2>Food you can list</h2><p>Sealed, commercially packaged food and drinks within their best-before date, and fresh fruit and vegetables. You must list allergens and storage needs, and follow your state's food safety rules.</p>
      <h2>What happens if rules are broken</h2><p>AAT may remove listings, hold payments while we investigate, suspend or close accounts, and report illegal activity to the police.</p>`),
    copyright: () => page("Copyright and photo takedown", l.termsVersion, `
      <p>Only upload photos and words you created, or have permission to use. Copying photos from other websites or other people's listings is not allowed.</p>
      <h2>How AAT protects photos</h2><ul><li>Uploaded photos are re-saved, which removes hidden data such as GPS location, and are marked with "AAT" and the provider's name.</li><li>AAT checks new photos against photos already on AAT. A listing using another person's photo is held for review.</li><li>Anyone can report a listing using <b>Report this listing</b>.</li></ul>
      <h2>If your photo or work was used without permission</h2><p>Email ${esc(l.copyrightEmail)} with: your name and contact details; the work you own; the AAT listing link; a statement that you believe the use is not authorised; and a statement that the information is accurate and you own the work or act for the owner. We will act promptly, usually by removing the listing, and tell the person who listed it.</p>
      <h2>If your listing was removed by mistake</h2><p>Reply to our email explaining why you have the right to use the material. We may restore the listing if the claim was wrong.</p>
      <h2>Repeat infringers</h2><p>Accounts that repeatedly use other people's work will be closed.</p>`),
    "delete-account": () => page("Delete your AAT account", l.termsVersion, `
      <p>You can delete your account and personal data at any time.</p>
      <h2>In the app</h2><ol><li>Log in and open <b>Profile › Settings</b>.</li><li>Under <b>Privacy</b>, press <b>Delete my account</b> and type DELETE to confirm.</li><li>Finish or cancel any open orders first.</li></ol>
      <h2>If you can't log in</h2><p>Email ${esc(l.privacyEmail)} from the email address on your account, with the subject "Delete my account". We'll confirm it's you and delete the account within 30 days.</p>
      <h2>What is deleted, and what is kept</h2><ul><li><b>Deleted:</b> your login, profile, mobile, saved addresses, ABN, listings and photos, and your optional settings.</li><li><b>Kept for 7 years, with your name and contact details removed:</b> completed orders and payment records, because tax law requires them, and messages linked to disputes.</li><li><b>Kept:</b> records of the agreements you accepted, so we can show what was agreed.</li></ul>`),
    cookies: () => page("Storage and tracking", l.termsVersion, `
      <p>AAT uses only what it needs to work. There are no advertising cookies, analytics trackers or session-recording tools.</p>
      <h2>What's stored on your device</h2><ul><li><b>Sign-in session</b> (essential): keeps you logged in.</li><li><b>Your search location and distance</b> (essential): so results stay near you.</li><li><b>Your choices</b> (essential): for example that you've seen this notice, or allowed the map.</li></ul>
      <h2>Third parties your device may contact</h2><ul><li><b>Supabase</b> (our database and sign-in) when you use AAT.</li><li><b>jsDelivr</b> (a code delivery network) to load the database software.</li><li><b>OpenStreetMap</b>, only when you open the map or look up a suburb. It receives your IP address. The app asks before it loads the map.</li><li><b>Cloudflare Turnstile</b>, only on the sign-up, login and password reset pages if AAT has switched the robot check on. It checks your browser is not a bot and receives your IP address. It does not use advertising cookies.</li></ul>
      <p>AAT's fonts are hosted by AAT itself, so no font service sees your visit.</p>`),
  };
  $("#view").innerHTML = (pages[which] || pages.terms)();
}

// First-visit notice: plain disclosure, no tracking to opt out of.
export function showStorageNotice() {
  try { if (localStorage.getItem("aat.notice") === "1") return; } catch { return; }
  const n = document.createElement("div");
  n.className = "notice"; n.setAttribute("role", "region"); n.setAttribute("aria-label", "Privacy notice");
  n.innerHTML = `<b>Your privacy on AAT</b><span class="small">AAT stores only what it needs to work: your sign-in and your search location. No advertising cookies, no trackers, no session recording. <a href="#cookies">Details</a> · <a href="#privacy">Privacy Policy</a></span><div><button class="btn small dark" type="button">OK</button></div>`;
  const pad = document.body.style.paddingBottom;
  n.querySelector("button").onclick = () => { try { localStorage.setItem("aat.notice", "1"); } catch {} n.remove(); document.body.style.paddingBottom = pad; };
  document.body.appendChild(n);
  // Leave room so the notice never covers the last button on the page.
  document.body.style.paddingBottom = `calc(${n.offsetHeight + 24}px + ${getComputedStyle(document.body).paddingBottom})`;
}

export const legalPage = (h) => ["terms", "privacy", "community", "copyright", "cookies", "delete-account"].includes(h);
export { L as legalInfo, go };
