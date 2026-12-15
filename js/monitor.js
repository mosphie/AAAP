// AAT performance and error monitoring: privacy-safe.
// Sends only: how long the page took to load, app error messages (file and line), and database calls
// slower than 2.5 seconds. No user ID, no IP address stored, no typing, no clicks, no screen recording.
// The server masks anything that looks like an email address or a long number.
import { S } from "./core.js";

let sent = 0;
const MAX_PER_VISIT = 15;
const send = (kind, value, label) => {
  if (sent >= MAX_PER_VISIT || !S.be || !S.be.logMetric) return;
  sent++;
  try { S.be.logMetric(kind, value == null ? null : Math.round(value), label ? String(label).slice(0, 160) : null); } catch {}
};
export const reportSlowCall = (label, ms) => { if (ms > 2500) send("slow_call", ms, label); };

export function startMonitoring() {
  const reportLoad = () => {
    const n = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    const ms = n && n.loadEventEnd > 0 ? n.loadEventEnd : performance.now();
    if (ms > 0) send("load", ms);
  };
  if (document.readyState === "complete") setTimeout(reportLoad, 0);
  else window.addEventListener("load", () => setTimeout(reportLoad, 0), { once: true });
  window.addEventListener("error", (e) => {
    if (!e || !e.message) return;
    const file = String(e.filename || "").split("/").pop().split("?")[0];
    send("error", null, `${e.message} @ ${file}:${e.lineno || 0}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e && e.reason; const m = r && (r.message || String(r));
    if (m) send("error", null, "Unhandled: " + String(m).slice(0, 120));
  });
}
