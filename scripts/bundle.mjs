import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

if (!existsSync(nextBin)) {
  console.error("[bundle] Next.js CLI not found. Run `pnpm install` first.");
  process.exit(1);
}

console.log("[bundle] Building unified Urlaach Studio frontend + backend...");
const res = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: root,
  stdio: "inherit",
});
if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const buildIdPath = path.join(root, ".next", "BUILD_ID");
if (!existsSync(buildIdPath)) {
  console.error(`[bundle] Expected build artifact not found: ${buildIdPath}`);
  process.exit(1);
}

console.log("[bundle] Ready: unified production build in .next/ (frontend + API + static assets)");
