/**
 * Copies the exact static image assets referenced by `website/` from `public/`
 * into `website/assets/` so GitHub Pages deploys cleanly without duplicating
 * binary files in git.
 */

import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = join(ROOT, "public");
const DST = join(ROOT, "website", "assets");

const REQUIRED_FILES = [
  "icon-512.png",
  "readme-hero.png",
  "home-templates/ad-brand.jpg",
  "home-templates/ad-social.jpg",
  "home-templates/ad-poster.jpg",
  "home-templates/ad-voice.jpg",
  "home-templates/anime-short.jpg",
  "home-templates/anime-char.jpg",
  "home-templates/exp-visual.jpg",
  "home-templates/short-film.jpg",
  "home-templates/short-microdrama.jpg",
  "home-templates/short-reel.jpg",
  "home-templates/short-ugc.jpg",
  "home-templates/prod-hero.jpg",
  "home-templates/prod-studio.jpg",
];

rmSync(DST, { recursive: true, force: true });
mkdirSync(DST, { recursive: true });

for (const rel of REQUIRED_FILES) {
  const from = join(SRC, rel);
  const to = join(DST, rel);
  if (!existsSync(from)) {
    throw new Error(`Missing website asset: public/${rel}`);
  }
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
}

console.log(`Prepared ${REQUIRED_FILES.length} assets in website/assets/`);
