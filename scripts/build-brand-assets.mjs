/* Builds every raster brand asset from the one mark geometry.

   The mark is authored once as SVG (src/app/icon.svg for the favicon,
   src/openhiggsfield/urlaach-mark.tsx for the interface). Apple, the web app
   manifest and Open Graph all need rasters, so this script draws the same
   64-unit Monolithic U-Doorway field in headless Chromium/Edge and screenshots
   it at each size.

     node scripts/build-brand-assets.mjs

   Point CHROME_BIN at any Chromium/Edge/Chrome binary to override detection.
   Outputs are committed — this runs when the mark changes, not on every build. */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/* ---------- the mark (60% Dark · 30% Cinema Red · 10% Iris Purple) ---------- */

const PLATE = "#0e0e10";
const RED = "#c82333";
const PURPLE = "#7b52ab";
const OVERPRINT = "#5b1b48";
const RIBBON_PATH =
  "M32.4 33.4 C24.5 34.4 20.6 39.2 23.8 44.2 C26.4 48.2 33.4 49.4 36.2 56.6 L45.2 56.6 C42.4 48.4 33.6 46.2 29.2 42.6 C25.6 39.6 27.6 36.0 32.4 34.6 Z";

/** Arched Risograph Doorway on a 64-unit field. Keep in step with src/app/icon.svg. */
function doorMark({ id = "m", red = RED, purple = PURPLE, overprint = OVERPRINT } = {}) {
  return `<defs>
    <clipPath id="${id}">
      <rect x="18" y="46.2" width="28" height="3.8"/>
    </clipPath>
  </defs>
  <path fill-rule="evenodd" fill="${red}" d="M18 50 V22 A14 14 0 0 1 46 22 V50 Z M21.8 46.2 H42.2 V22 A10.2 10.2 0 0 0 21.8 22 Z"/>
  <polygon points="41.4,17.8 32.4,21.6 32.4,42.6 41.4,45.8" fill="${red}"/>
  <path d="${RIBBON_PATH}" fill="${purple}"/>
  <path d="${RIBBON_PATH}" fill="${overprint}" clip-path="url(#${id})"/>`;
}

const markSvg = (size, opts) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">${doorMark(opts)}</svg>`;

const roundedPlate = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
  <rect width="64" height="64" rx="14" fill="${PLATE}"/>
  <rect x="0.2" y="0.2" width="63.6" height="63.6" rx="13.8" fill="none" stroke="rgba(242,238,233,0.14)" stroke-width="0.4"/>
  ${doorMark({ id: `rp-${size}` })}
</svg>`;

/** Full-bleed square: Apple and the maskable spec apply their own mask. */
const bleedPlate = (size, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
  <rect width="64" height="64" fill="${PLATE}"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${doorMark({ id: `bp-${size}` })}</g>
</svg>`;

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='128' height='128'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.5'/%3E%3C/svg%3E\")";

/* ---------- renderer ---------- */

function findChrome() {
  const candidates = [
    process.env.CHROME_BIN,
    // Windows standard installs (Chrome, Edge, Brave)
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    join(homedir(), "AppData\\Local\\Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macOS
    ...["1237", "1228"].map((build) =>
      join(
        homedir(),
        "Library/Caches/ms-playwright",
        `chromium-${build}/chrome-mac-arm64`,
        "Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
      ),
    ),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    // Linux
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  const found = candidates.find((candidate) => existsSync(candidate));
  if (found) return found;
  throw new Error(
    "No Chrome/Edge binary found. Install one, or set CHROME_BIN to a Chrome/Chromium executable.",
  );
}

const CHROME = findChrome();
const ROOT = resolve(import.meta.dirname, "..");
const WORK = mkdtempSync(join(tmpdir(), "urlaach-brand-"));

function shoot(out, html, width, height, { transparent = false } = {}) {
  const page = join(WORK, `${width}x${height}-${Math.abs(hash(out))}.html`);
  writeFileSync(page, html);
  mkdirSync(resolve(out, ".."), { recursive: true });
  execFileSync(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=1",
      "--virtual-time-budget=6000",
      ...(transparent ? ["--default-background-color=00000000"] : []),
      `--window-size=${width},${height}`,
      `--screenshot=${out}`,
      pathToFileURL(page).href,
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  console.log(`  ${out.replace(`${ROOT}\\`, "").replace(`${ROOT}/`, "")}  ${width}x${height}`);
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  return h;
}

const shell = (body, bg = "transparent") =>
  `<!doctype html><meta charset="utf-8"><style>
   *{margin:0;padding:0;box-sizing:border-box}
   html,body{width:100%;height:100%;background:${bg};overflow:hidden}
   body{display:flex}
   </style>${body}`;

/* ---------- app icons ---------- */

console.log("app icons");
shoot(join(ROOT, "public/icon-512.png"), shell(roundedPlate(512)), 512, 512, {
  transparent: true,
});
shoot(join(ROOT, "public/icon-192.png"), shell(roundedPlate(192)), 192, 192, {
  transparent: true,
});
// Maskable keeps the mark inside the 80%-diameter safe circle.
shoot(join(ROOT, "public/icon-maskable-512.png"), shell(bleedPlate(512, 0.82)), 512, 512);
shoot(join(ROOT, "src/app/apple-icon.png"), shell(bleedPlate(180, 1)), 180, 180);

/* ---------- open graph card ---------- */

const og = `<!doctype html><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&display=block" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:1200px;height:630px;overflow:hidden}
  body{
    position:relative;
    background:
      radial-gradient(85% 75% at 88% 18%, rgba(123,82,171,0.16), transparent 56%),
      radial-gradient(90% 85% at 12% 96%, rgba(200,35,51,0.14), transparent 58%),
      #0e0e10;
    color:#f2eee9;
    font-family:Inter, ui-sans-serif, system-ui, sans-serif;
    -webkit-font-smoothing:antialiased;
    padding:72px 88px;
    display:flex;
    flex-direction:column;
    justify-content:space-between;
  }
  .field{position:absolute;top:74px;right:68px;line-height:0;opacity:0.22}
  .grain{position:absolute;inset:0;background-image:${GRAIN};background-size:180px;opacity:.05}
  .band{position:relative}
  .mid{position:relative;flex:1;display:flex;align-items:center}
  .mark{display:flex;align-items:center}
  h1{font-family:"Cormorant Garamond",Georgia,serif;font-size:108px;font-weight:500;letter-spacing:-.015em;line-height:.94;color:#f2eee9}
  .descriptor{margin-top:18px;font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:14px;font-weight:500;letter-spacing:.28em;text-transform:uppercase;color:#9c72ce}
  .rule{margin:30px 0 24px;width:440px;height:1px;background:rgba(242,238,233,.12)}
  p{font-size:22px;line-height:1.45;color:#b6b1ac;max-width:540px;letter-spacing:-.01em}
</style>
<div class="field">${markSvg(468, { id: "og-bg", red: "rgba(200,35,51,0.72)", purple: "rgba(123,82,171,0.85)" })}</div>
<div class="band mark">${markSvg(64, { id: "og-fg" })}</div>
<div class="mid"><div class="band">
  <h1>Urlaach Studio</h1>
  <div class="descriptor">AI Film &amp; Commercial Studio</div>
  <div class="rule"></div>
  <p>Where every open door becomes a finished frame — built for commercials, brand films, microdramas, and social reels.</p>
</div></div>
<div class="grain"></div>`;

console.log("open graph");
shoot(join(ROOT, "public/og.png"), og, 1200, 630);

rmSync(WORK, { recursive: true, force: true });
