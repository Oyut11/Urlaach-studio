import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const buildIdPath = path.join(root, ".next", "BUILD_ID");

if (!existsSync(nextBin)) {
  console.error("[studio] Dependencies missing. Run `pnpm install` first.");
  process.exit(1);
}

if (!existsSync(buildIdPath)) {
  console.error("[studio] Production build missing. Run `pnpm bundle` first.");
  process.exit(1);
}

const port = process.env.PORT?.trim() || "3000";
const hostname = process.env.HOSTNAME?.trim() || "127.0.0.1";

const env = {
  ...process.env,
  NODE_ENV: "production",
  URLAACH_APP_ROOT: root,
};

const child = spawn(process.execPath, [nextBin, "start", "-H", hostname, "-p", port], {
  cwd: root,
  env,
  stdio: "inherit",
});

const shutdown = () => {
  if (!child.killed) {
    child.kill();
  }
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
child.on("exit", (code) => {
  process.exit(code ?? 0);
});
