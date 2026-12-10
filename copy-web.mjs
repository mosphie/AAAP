// Copies the AAT web app (the folder above this one) into www/, which Capacitor packages into the apps.
// It also downloads the Supabase library into js/vendor/supabase.js (once), so the apps don't load
// code from the internet at run time (Apple's rules) and browsers never contact jsDelivr.
import { cpSync, rmSync, mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), web = resolve(here, "../.."), out = resolve(here, "../www");
const vendor = resolve(web, "js/vendor/supabase.js");
const SUPABASE_UMD = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";

if (!existsSync(vendor)) {
  console.log("Downloading the Supabase library into js/vendor/supabase.js …");
  const r = await fetch(SUPABASE_UMD);
  if (!r.ok) { console.error("Download failed: " + r.status + ". Check your internet connection."); process.exit(1); }
  mkdirSync(dirname(vendor), { recursive: true }); writeFileSync(vendor, await r.text());
}
const cfgText = readFileSync(resolve(web, "config.js"), "utf8");
if (/supabase:\s*null/.test(cfgText)) console.warn("WARNING: config.js has supabase: null, so the app will run in demo mode. Fill in your Supabase keys first.");
else if (!/selfHost:\s*true/.test(cfgText)) console.warn("WARNING: set selfHost: true inside supabase: { … } in config.js, so the app uses js/vendor/supabase.js.");
if (/YOUR-USERNAME/.test(cfgText)) console.warn("WARNING: set siteUrl in config.js to your real web address.");

const items = ["index.html", "config.js", "frame-guard.js", "manifest.webmanifest", "sw.js", "js", "fonts", "icons"];
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const f of items) {
  const src = resolve(web, f);
  if (!existsSync(src)) { console.error("Missing " + f + ": run this from the mobile folder inside the AAT app folder."); process.exit(1); }
  cpSync(src, resolve(out, f), { recursive: true });
}
console.log("Copied the AAT web app into mobile/www");
