// AAT bar charts: plain HTML and CSS, so they need no outside library (nothing extra to load,
// nothing that breaks the Content Security Policy). One colour per chart (one series), so the
// bars never rely on colour to tell series apart. Each bar has a hover/focus tooltip, and each
// chart has a "Show as table" view for screen readers and exact numbers.
import { esc } from "./core.js";

let tipEl = null;
function tip() {
  if (tipEl) return tipEl;
  tipEl = document.createElement("div");
  tipEl.className = "ctip"; tipEl.setAttribute("role", "tooltip"); tipEl.hidden = true;
  document.body.appendChild(tipEl);
  const show = (el) => {
    const r = el.getBoundingClientRect();
    tipEl.textContent = el.dataset.tip; tipEl.hidden = false;
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    tipEl.style.top = Math.max(8, r.top - h - 8) + "px";
  };
  const hide = () => { tipEl.hidden = true; };
  document.addEventListener("mouseover", (e) => { const b = e.target.closest && e.target.closest("[data-tip]"); b ? show(b) : hide(); });
  document.addEventListener("focusin", (e) => { const b = e.target.closest && e.target.closest("[data-tip]"); b ? show(b) : hide(); });
  document.addEventListener("scroll", hide, true);
  return tipEl;
}

// A rounded-up scale maximum: 1, 2, 5 × 10^n.
function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v)), f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// Vertical bars over time. rows: [{ label, value }]. fmt formats a value for labels and tooltips.
export function columnChart({ title, rows, fmt = (v) => String(v), note = "", summary = "total" }) {
  tip();
  const max = niceMax(Math.max(0, ...rows.map((r) => r.value)));
  const every = Math.ceil(rows.length / 5);   // at most ~5 date labels, counted back from the newest, so they never collide
  const total = rows.reduce((t, r) => t + r.value, 0);
  return `<figure class="chart">
    <figcaption><b>${esc(title)}</b><span class="muted small">${summary === "average" ? "Average " + esc(fmt(Math.round(total / Math.max(1, rows.filter((r) => r.value).length)))) : "Total " + esc(fmt(total))}${note ? " · " + esc(note) : ""}</span></figcaption>
    ${total === 0 ? `<div class="cempty muted small">No data in this period yet</div>` : ""}
    <div class="cplot${total === 0 ? " hide" : ""}" role="img" aria-label="${esc(title)}: ${esc(rows.map((r) => r.label + " " + fmt(r.value)).join(", "))}">
      <div class="cgrid" aria-hidden="true"><span data-v="${esc(fmt(max))}"></span><span data-v="${esc(fmt(max / 2))}"></span><span data-v="${esc(fmt(0))}"></span></div>
      <div class="cbars" style="--n:${rows.length}">
        ${rows.map((r, i) => `<div class="ccol" tabindex="0" data-tip="${esc(r.label)}: ${esc(fmt(r.value))}">
          <div class="cbar${r.value ? "" : " zero"}" style="height:${r.value ? Math.max(1.5, (r.value / max) * 100) : 0}%"></div>
          <span class="clab">${(rows.length - 1 - i) % every === 0 ? esc(r.label) : ""}</span></div>`).join("")}
      </div></div>
    ${tableView(rows, fmt)}</figure>`;
}

// Horizontal bars for categories, each labelled with its name and value (no legend needed).
export function barList({ title, rows, fmt = (v) => String(v), note = "" }) {
  tip();
  const max = niceMax(Math.max(0, ...rows.map((r) => r.value)));
  return `<figure class="chart">
    <figcaption><b>${esc(title)}</b>${note ? `<span class="muted small">${esc(note)}</span>` : ""}</figcaption>
    <div class="hbars">${rows.map((r) => `<div class="hrow" tabindex="0" data-tip="${esc(r.label)}: ${esc(fmt(r.value))}${r.extra ? " · " + esc(r.extra) : ""}">
      <span class="hlab">${esc(r.label)}</span>
      <span class="htrack"><span class="hbar" style="width:${r.value ? Math.max(1, (r.value / max) * 100) : 0}%"></span></span>
      <span class="hval">${esc(fmt(r.value))}</span></div>`).join("")}</div>
    ${tableView(rows, fmt)}</figure>`;
}

function tableView(rows, fmt) {
  return `<details class="ctable"><summary class="small muted">Show as table</summary><table><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${esc(fmt(r.value))}</td></tr>`).join("")}</tbody></table></details>`;
}

// Helpers: the last n days / weeks as buckets, newest last.
const DAY = 864e5;
export function lastDays(n, locale = "en-AU") {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Array.from({ length: n }, (_, i) => {
    const start = today.getTime() - (n - 1 - i) * DAY;
    return { start, end: start + DAY, label: new Date(start).toLocaleDateString(locale, { day: "numeric", month: "short" }) };
  });
}
export function lastWeeks(n, locale = "en-AU") {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monday = today.getTime() - ((today.getDay() + 6) % 7) * DAY;
  return Array.from({ length: n }, (_, i) => {
    const start = monday - (n - 1 - i) * 7 * DAY;
    return { start, end: start + 7 * DAY, label: new Date(start).toLocaleDateString(locale, { day: "numeric", month: "short" }) };
  });
}
export const bucketSum = (buckets, items, timeOf, valueOf = () => 1) =>
  buckets.map((b) => ({ label: b.label, value: items.reduce((t, x) => { const at = timeOf(x); return at >= b.start && at < b.end ? t + valueOf(x) : t; }, 0) }));
