// Seller details: published by the seller, checked by buyers. AAT does NOT verify them (AAT is only
// the platform). We show them clearly labelled, with a link to the free official ABN register, and
// check only that an ABN number is well-formed.
import { S, $, esc, dateStr, toast, busy, myProfile, publishProfile, profilePrivacy } from "./core.js";

// ABN checksum (Australian Business Register rule). Format only: it doesn't prove the business exists.
export function abnValid(v) {
  const d = String(v || "").replace(/\D/g, "");
  if (d.length !== 11) return false;
  const w = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  return d.split("").reduce((t, c, i) => t + (Number(c) - (i === 0 ? 1 : 0)) * w[i], 0) % 89 === 0;
}
const abnLink = (abn) => `https://abr.business.gov.au/ABN/View?abn=${encodeURIComponent(String(abn).replace(/\D/g, ""))}`;

// Public view of a seller: their published details plus facts from AAT's own records.
export function badgesHtml(profile, opts = {}) {
  if (!profile) return "";
  const c = profile.credentials || {}, rows = [];
  if (c.abn) rows.push(`<span class="badge">ABN ${esc(c.abn)} · <a href="${esc(abnLink(c.abn))}" target="_blank" rel="noopener noreferrer">check on ABN Lookup ↗</a></span>`);
  if (c.licenceNumber) rows.push(`<span class="badge">${esc(c.licenceType || "Licence")} ${esc(c.licenceNumber)}${c.licenceState ? " (" + esc(c.licenceState) + ")" : ""}</span>`);
  if (c.insurer) rows.push(`<span class="badge">Insured with ${esc(c.insurer)}${c.insuranceExpiry ? " until " + esc(c.insuranceExpiry) : ""}</span>`);
  const facts = [];
  if (opts.sales != null) facts.push(`<span class="badge">${esc(opts.sales)} completed ${opts.sales === 1 ? "sale" : "sales"}</span>`);
  if (profile.createdAt && opts.since !== false) facts.push(`<span class="badge">Member since ${esc(dateStr(profile.createdAt))}</span>`);
  return `${rows.length ? `<div class="badges">${rows.join("")}</div><p class="small muted" style="margin:0">Published by the seller. <b>Not checked by AAT</b>: check these yourself before you pay (ABN Lookup, the state licence register, or ask for the insurance certificate).</p>` : ""}
    ${facts.length ? `<div class="badges">${facts.join("")}</div>` : ""}`;
}

// The seller's form (Profile › Details): what to publish.
export function trustSectionHtml() {
  const c = myProfile().credentials || {};
  return `<fieldset><legend>Show buyers you're legit (optional)</legend>
    <p class="small" style="margin:0">Publish details buyers can check for themselves. They appear on your profile and listings. AAT doesn't check them: buyers do, using the official registers. Only publish details that are yours and current. False details break the Terms.</p>
    <form class="form" id="credForm" style="margin-top:8px">
      <div class="field"><label for="cAbn">ABN</label><input id="cAbn" inputmode="numeric" maxlength="14" value="${esc(c.abn || "")}" placeholder="51 824 753 556"></div>
      <div class="row2"><div class="field"><label for="cLt">Licence type</label><input id="cLt" maxlength="40" value="${esc(c.licenceType || "")}" placeholder="e.g. Electrician"></div>
        <div class="field"><label for="cLn">Licence number</label><input id="cLn" maxlength="30" value="${esc(c.licenceNumber || "")}"></div></div>
      <div class="field"><label for="cLs">Licence state</label><select id="cLs">${["", "NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"].map((x) => `<option ${c.licenceState === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div class="row2"><div class="field"><label for="cIn">Insurer (public liability)</label><input id="cIn" maxlength="60" value="${esc(c.insurer || "")}"></div>
        <div class="field"><label for="cIe">Insured until</label><input id="cIe" type="date" value="${esc(c.insuranceExpiry || "")}"></div></div>
      <p class="hint">Don't publish ID documents, card numbers or your home address. If a buyer wants to see ID, show it in person: never send a copy.</p>
      <div class="err" id="cErr"></div><button class="btn" type="submit">Save published details</button></form>
  </fieldset>`;
}
export function bindTrustSection() {
  const f = $("#credForm"); if (!f) return;
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = f.querySelector("[type=submit]"), err = $("#cErr"); err.textContent = "";
    const cred = { abn: $("#cAbn").value.trim(), licenceType: $("#cLt").value.trim(), licenceNumber: $("#cLn").value.trim(), licenceState: $("#cLs").value,
      insurer: $("#cIn").value.trim(), insuranceExpiry: $("#cIe").value, updatedAt: Date.now() };
    if (cred.abn && !abnValid(cred.abn)) return (err.textContent = "That ABN isn't valid. Check the 11 digits.");
    if (cred.licenceNumber && !cred.licenceType) return (err.textContent = "Add the licence type too.");
    Object.keys(cred).forEach((k) => { if (cred[k] === "") delete cred[k]; });
    busy(b, true, "Saving…");
    try { await publishProfile({ credentials: cred }); toast(profilePrivacy().hide.credentials ? "Saved (hidden from others: see Settings › What others see)" : "Published on your profile"); }
    catch (x) { err.textContent = x.message; }
    busy(b, false);
  };
}
