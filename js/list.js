import { holdText } from "./profile.js";
import { cfg, S, $, $$, esc, img, money, cents, go, toast, busy, compress, photoHash, hamming, PHOTO_MATCH, TYPES, CATS, CONDITIONS, AVAIL, geocode, locate, fuzz, pct, ensureVerified, myProfile } from "./core.js";

let draft = [], gps = null;

export function renderList() {
  if (S.suspended) { $("#view").innerHTML = `<section class="page"><h1>${({ hold: "Account on hold", security: "Account locked for a security check", ban: "Account banned" })[S.suspension && S.suspension.auto] || "Account suspended"}</h1><p class="muted">${esc(holdText())}</p></section>`; return; }
  const l = S.editingId ? S.listings.find((x) => x.id === S.editingId && x.providerId === S.user.uid) : null;
  if (!l) S.editingId = null;
  draft = [...(l?.photos || [])]; gps = null;
  const v = l || { type: S.listType || "", suburb: myProfile().suburb, postcode: myProfile().postcode, collection: true, availability: "now", online: true, quantity: 1, condition: "Good", rateUnit: "day", sealed: true };
  const typeCards = Object.entries(TYPES).map(([k, t]) => `<label class="opt"><input type="radio" name="type" value="${k}" ${v.type === k ? "checked" : ""}><span><b>${t.sellLabel || t.label}</b><br><span class="muted small">${{ rent: "Let people hire something and give it back.", buy: "Sell a product or consumables, from marshmallows to furniture.", service: "Offer your time or skills." }[k]}</span></span></label>`).join("");
  $("#view").innerHTML = `<section class="page"><h1>${l ? "Edit listing" : "+ List something"}</h1>
    <p class="muted">Takes about two minutes. Free to list: AAT keeps ${pct(cfg.commissionRate ?? 0.1)} when you earn.</p>
    <form class="form" id="lf" novalidate>
      <fieldset><legend>1 · What kind of listing?</legend><div class="row2" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">${typeCards}</div></fieldset>
      <div id="rest" class="form ${v.type ? "" : "hide"}" style="max-width:none">
      <fieldset><legend>2 · Photos</legend><div class="photos" id="ph"></div><input type="file" id="file" accept="image/*" multiple>
        <span class="hint">Up to 4. Hidden data such as GPS location is removed, and each photo is marked "AAT · ${esc(S.profile?.name || "")}".</span>
        <label class="opt" id="rightsF"><input type="checkbox" id="rights" ${l?.photoRights ? "checked" : ""}><span><b>These are my own photos, or I have permission to use them</b><br><span class="muted small">Photos copied from other websites or other AAT listings are held for review. <a href="#copyright" target="_blank" rel="noopener">Copyright rules</a></span></span></label></fieldset>
      <fieldset id="origF"><legend>Original or genuine? (optional)</legend>
        <label class="opt"><input type="checkbox" id="orig" ${l?.original ? "checked" : ""}><span><b>This is an original, genuine item</b><br><span class="muted small">Not a copy, replica or fake. Selling fakes is illegal and gets accounts banned.</span></span></label>
        <div id="origMore" class="${l?.original ? "" : "hide"}">
          <div class="field"><label for="origNote">How can a buyer check? (shown on the listing)</label><input id="origNote" maxlength="200" value="${esc(l?.originalNote || "")}" placeholder="e.g. Receipt from JB Hi-Fi, March 2025. Serial number shown in photo 3."></div>
          <span class="hint">Tip: add a photo of the receipt or serial number to your listing photos, with your name and address covered. Buyers check it themselves: AAT doesn't.</span></div>
      </fieldset>
      <fieldset><legend>3 · Details</legend>
        <div class="field"><label for="title">Name</label><input id="title" maxlength="80" value="${esc(v.title)}" placeholder="e.g. Bosch cordless drill"></div>
        <div class="field"><label for="desc">Description</label><textarea id="desc" maxlength="2000" placeholder="What it is, what's included, anything to know">${esc(v.description)}</textarea></div>
        <div class="row2"><div class="field"><label for="cat">Category</label><select id="cat"></select></div>
          <div class="field" id="condF"><label for="cond">Condition</label><select id="cond">${CONDITIONS.map((c) => `<option ${v.condition === c ? "selected" : ""}>${c}</option>`).join("")}</select></div></div>
      </fieldset>
      <fieldset id="consF" class="hide"><legend>Consumable details</legend>
        <div class="row2"><div class="field"><label for="bb">Best before / expiry</label><input id="bb" type="date" value="${esc(v.bestBefore || "")}"></div>
          <label class="opt" style="align-self:end"><input type="checkbox" id="sealed" ${v.sealed !== false ? "checked" : ""}><span><b>Unopened / sealed</b></span></label></div>
        <div class="row2"><div class="field"><label for="allergens">Allergens</label><input id="allergens" value="${esc(v.allergens || "")}" placeholder="e.g. contains gelatine, may contain nuts"></div>
          <div class="field"><label for="storage">Storage / handling</label><input id="storage" value="${esc(v.storage || "")}" placeholder="e.g. keep frozen"></div></div>
        <span class="hint">Only list food that is safe, in date and allowed to be sold. Check the AAT prohibited items list before you post.</span>
      </fieldset>
      <fieldset><legend>4 · Price</legend>
        <div class="row2"><div class="field"><label for="price">Price (${esc(cfg.currency || "AUD")})</label><input id="price" inputmode="decimal" value="${v.price ? (v.price / 100).toFixed(2) : ""}" placeholder="0.00"></div>
          <div class="field" id="unitF"><label for="rateUnit">Per</label><select id="rateUnit"></select></div>
          <div class="field" id="qtyF"><label for="qty">Quantity available</label><input id="qty" type="number" min="1" value="${esc(v.quantity || 1)}"></div>
          <div class="field" id="packF"><label for="unit">Unit (optional)</label><input id="unit" value="${esc(v.unit || "")}" placeholder="e.g. packet, bag, kg"></div>
          <div class="field" id="depF"><label for="deposit">Refundable deposit (optional)</label><input id="deposit" inputmode="decimal" value="${v.deposit ? (v.deposit / 100).toFixed(2) : ""}" placeholder="0.00"></div></div>
        <div class="sum" id="earn"></div>
      </fieldset>
      <fieldset><legend>5 · Availability</legend>
        <div class="row2"><div class="field"><label for="avail">When can people get it?</label><select id="avail">${Object.entries(AVAIL).map(([k, t]) => `<option value="${k}" ${v.availability === k ? "selected" : ""}>${t}</option>`).join("")}</select></div>
          <label class="opt" style="align-self:end"><input type="checkbox" id="online" ${v.online !== false ? "checked" : ""}><span><b>I'm available right now</b><br><span class="muted small">Switch off any time, e.g. when you're out.</span></span></label></div>
        <div class="field" id="availNoteF"><label for="availNote">Availability notes (optional)</label><input id="availNote" value="${esc(v.availNote || "")}" placeholder="e.g. weekdays after 5 pm"></div>
      </fieldset>
      <fieldset id="fulF"><legend>6 · Collection and delivery</legend>
        <label class="opt"><input type="checkbox" id="col" ${v.collection ? "checked" : ""}><span><b>Collection</b><br><span class="muted small">The person picks it up from you.</span></span></label>
        <div class="field" id="colNoteF"><label for="colNote">Collection instructions (optional)</label><input id="colNote" value="${esc(v.collectionNotes || "")}" placeholder="e.g. side gate, call on arrival"></div>
        <label class="opt"><input type="checkbox" id="del" ${v.delivery ? "checked" : ""}><span><b>I can deliver</b><br><span class="muted small">Set your fee and how far you'll go.</span></span></label>
        <div class="row2" id="delF"><div class="field"><label for="dFee">Delivery fee</label><input id="dFee" inputmode="decimal" value="${v.deliveryFee ? (v.deliveryFee / 100).toFixed(2) : ""}" placeholder="0.00"></div>
          <div class="field"><label for="dRad">Delivery radius (km)</label><input id="dRad" type="number" min="1" value="${esc(v.deliveryRadiusKm || 5)}"></div>
          <div class="field"><label for="dMin">Minimum order for delivery</label><input id="dMin" inputmode="decimal" value="${v.deliveryMin ? (v.deliveryMin / 100).toFixed(2) : ""}" placeholder="none"></div></div>
      </fieldset>
      <fieldset id="svcF"><legend>6 · Service area</legend>
        <div class="field"><label for="sRad">How far will you travel? (km)</label><input id="sRad" type="number" min="1" value="${esc(v.serviceRadiusKm || 10)}"></div>
        <span class="hint">Some services need a licence or insurance. Only offer work you're qualified and allowed to do.</span>
      </fieldset>
      <fieldset><legend>7 · Location</legend>
        <div class="row2"><div class="field"><label for="sub">Suburb</label><input id="sub" value="${esc(v.suburb || "")}"></div>
          <div class="field"><label for="pc">Postcode</label><input id="pc" inputmode="numeric" value="${esc(v.postcode || "")}"></div></div>
        <button type="button" class="btn" id="gps">Use my current location</button>
        <span class="hint" id="gpsNote">Buyers only see your suburb and an approximate pin, never your address.</span>
      </fieldset>
      <div class="err" id="lErr"></div>
      <div class="pills"><button class="btn primary" type="submit">${l ? "Save changes" : "Publish"}</button>
        ${l ? `<button class="btn ${l.status === "review" || l.status === "removed" ? "hide" : ""}" type="button" id="pause">${l.status === "paused" ? "Resume listing" : "Pause listing"}</button><button class="btn danger" type="button" id="delL">Delete</button>` : ""}
        <a class="btn ghost" href="#profile">Cancel</a></div>
      </div>
    </form></section>`;

  const type = () => $("#lf").querySelector("input[name=type]:checked")?.value;
  const show = (id, on) => $(id).classList.toggle("hide", !on);
  const sync = () => {
    const t = type(); show("#rest", !!t); if (!t) return;
    const cats = CATS.filter((c) => (t === "service" ? c.service || c.id === "other" : !c.service));
    const curCat = $("#cat").value || v.category;
    $("#cat").innerHTML = cats.map((c) => `<option value="${c.id}" ${curCat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("");
    const units = t === "rent" ? ["hour", "day", "week"] : t === "service" ? ["hour", "job"] : [];
    const curU = $("#rateUnit").value || v.rateUnit;
    $("#rateUnit").innerHTML = units.map((u) => `<option value="${u}" ${curU === u ? "selected" : ""}>${u === "job" ? "job (fixed price)" : u}</option>`).join("");
    show("#unitF", t !== "buy"); show("#qtyF", t === "buy"); show("#packF", t === "buy"); show("#depF", t === "rent");
    show("#condF", t !== "service"); show("#fulF", t !== "service"); show("#svcF", t === "service"); show("#origF", t !== "service");
    const cat = CATS.find((c) => c.id === $("#cat").value);
    show("#consF", t === "buy" && !!cat?.consumable);
    show("#delF", $("#del").checked); show("#colNoteF", $("#col").checked);
    const p = cents($("#price").value), c = Math.round(p * (cfg.commissionRate ?? 0.1));
    $("#earn").innerHTML = p ? `<div><span>You receive per ${t === "buy" ? esc($("#unit").value || "item") : esc($("#rateUnit").value || "unit")}</span><span>${money(p - c)}</span></div><div class="small muted"><span>after AAT's ${pct(cfg.commissionRate ?? 0.1)} commission (${money(c)})</span><span></span></div>` : `<div class="muted">Enter a price to see what you'll receive.</div>`;
  };
  const drawPh = () => { $("#ph").innerHTML = draft.map((p, i) => `<div class="p"><img src="${esc(img(p))}" alt=""><button type="button" data-i="${i}" aria-label="Remove photo">×</button></div>`).join(""); };
  drawPh(); sync();
  $("#lf").addEventListener("change", sync); $("#lf").addEventListener("input", (e) => { if (["price", "unit"].includes(e.target.id)) sync(); });
  $("#ph").onclick = (e) => { const b = e.target.closest("button[data-i]"); if (b) { draft.splice(+b.dataset.i, 1); drawPh(); } };
  $("#file").onchange = async (e) => {
    for (const f of [...e.target.files].slice(0, 4 - draft.length)) { try { draft.push(await compress(f, 800, 0.7, `AAT · ${S.profile?.name || ""}`)); } catch { toast("One photo couldn't be read."); } }
    e.target.value = ""; drawPh();
  };
  $("#gps").onclick = async (e) => {
    busy(e.currentTarget, true, "Finding you…");
    try { const p = await locate(); gps = { lat: fuzz(p.lat), lng: fuzz(p.lng) }; $("#gpsNote").textContent = "Location set. Buyers see an approximate pin only."; }
    catch (x) { $("#gpsNote").textContent = x.message; }
    busy(e.currentTarget, false);
  };
  if (l) {
    $("#pause").onclick = async () => { await S.be.update("listings/" + l.id, { status: l.status === "paused" ? "active" : "paused", updatedAt: Date.now() }); toast(l.status === "paused" ? "Listing is live again" : "Listing paused"); S.editingId = null; go("profile"); };
    $("#delL").onclick = async () => {
      if (S.orders.some((o) => o.listingId === l.id && ["requested", "accepted", "handedover"].includes(o.status))) return toast("This listing has open orders. Finish or cancel them first.");
      if (!confirm("Delete this listing for good?")) return;
      await S.be.del("listings/" + l.id); S.editingId = null; toast("Listing deleted"); go("profile");
    };
  }
  $("#orig").onchange = (e) => $("#origMore").classList.toggle("hide", !e.target.checked);
  $("#lf").onsubmit = async (e) => {
    e.preventDefault();
    const t = type(), err = $("#lErr"), btn = $("#lf [type=submit]");
    const data = {
      type: t, title: $("#title").value.trim(), description: $("#desc").value.trim(), category: $("#cat").value,
      condition: t === "service" ? "" : $("#cond").value, photos: draft, price: cents($("#price").value),
      rateUnit: t === "buy" ? "" : $("#rateUnit").value, quantity: t === "buy" ? Math.max(0, parseInt($("#qty").value) || 0) : 1,
      unit: t === "buy" ? $("#unit").value.trim() : "", deposit: t === "rent" ? cents($("#deposit").value) : 0,
      availability: $("#avail").value, online: $("#online").checked, availNote: $("#availNote").value.trim(),
      collection: t !== "service" && $("#col").checked, collectionNotes: $("#colNote").value.trim(),
      delivery: t !== "service" && $("#del").checked, deliveryFee: cents($("#dFee").value), deliveryRadiusKm: +$("#dRad").value || 0, deliveryMin: cents($("#dMin").value),
      serviceRadiusKm: t === "service" ? +$("#sRad").value || 0 : 0,
      suburb: $("#sub").value.trim(), postcode: $("#pc").value.trim(), updatedAt: Date.now(),
      original: t !== "service" && $("#orig").checked, originalNote: t !== "service" && $("#orig").checked ? $("#origNote").value.trim() : "",
    };
    const cat = CATS.find((c) => c.id === data.category);
    data.consumable = t === "buy" && !!cat?.consumable;
    if (data.consumable) Object.assign(data, { bestBefore: $("#bb").value, sealed: $("#sealed").checked, allergens: $("#allergens").value.trim(), storage: $("#storage").value.trim() });
    if (!data.delivery) Object.assign(data, { deliveryFee: 0, deliveryMin: 0 });
    const problems = [];
    if (!t) problems.push("choose a listing type");
    if (!data.title) problems.push("add a name");
    if (data.price <= 0) problems.push("set a price above $0 (AAT doesn't do free or give-away listings)");
    if (t === "buy" && data.quantity < 1) problems.push("set a quantity of at least 1");
    if (t !== "service" && !data.collection && !data.delivery) problems.push("choose collection, delivery or both");
    if (!data.suburb) problems.push("add your suburb");
    if (data.consumable && data.bestBefore && new Date(data.bestBefore + "T23:59") < new Date()) problems.push("this item is past its best-before date and can't be listed");
    if (JSON.stringify(draft).length > 900000) problems.push("use fewer or smaller photos");
    if (draft.length && !$("#rights").checked) problems.push("confirm the photos are yours or that you have permission to use them");
    if (problems.length) return (err.textContent = "Please " + problems.join(", ") + ".");
    if (!(await ensureVerified(err))) return;
    busy(btn, true, l ? "Saving…" : "Publishing…");
    try {
      let pos = gps;
      if (!pos && l && l.suburb === data.suburb && l.postcode === data.postcode && l.lat != null) pos = { lat: l.lat, lng: l.lng };
      if (!pos) {
        try { const g = await geocode(`${data.suburb} ${data.postcode} Australia`); pos = { lat: fuzz(g.lat), lng: fuzz(g.lng) }; }
        catch { const f = S.loc || cfg.defaultLocation; pos = { lat: fuzz(f.lat), lng: fuzz(f.lng) }; toast("Couldn't look up that suburb, so we used your search location for the map pin."); }
      }
      Object.assign(data, pos);
      // Stolen-photo check: compare fingerprints with every other provider's photos.
      data.photoHashes = [];
      for (const src of draft) { try { data.photoHashes.push(await photoHash(src)); } catch { data.photoHashes.push(""); } }
      data.photoRights = draft.length ? true : false; data.photoRightsAt = draft.length ? Date.now() : null;
      const copied = data.photoHashes.some((h) => h && S.listings.some((o) => o.providerId !== S.user.uid && o.status !== "removed" && (o.photoHashes || []).some((x) => hamming(h, x) <= PHOTO_MATCH)));
      if (copied) data.status = "review";
      else if (l && l.status === "review") data.status = "review";
      if (l) await S.be.update("listings/" + l.id, data);
      else await S.be.add("listings", { status: "active", ...data, providerId: S.user.uid, providerName: S.profile.name, booked: [], createdAt: Date.now() });
      S.editingId = null; draft = [];
      if (data.status === "review") toast(copied ? "A photo matches one in another listing, so AAT will review this listing before it goes live." : "Saved. This listing is still waiting for AAT review.");
      else toast(l ? "Listing updated" : "Your listing is live!");
      go(l || data.status === "review" ? "profile" : "home");
    } catch (x) { err.textContent = x.message; busy(btn, false); }
  };
}
