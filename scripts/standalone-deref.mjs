#!/usr/bin/env node
/**
 * Dereference symlinks inside .next/standalone.
 *
 * Next.js standalone output preserves pnpm's symlinked node_modules layout.
 * Those links are useless (and broken) once the bundle is copied into an
 * installer or run on another machine — and on some systems they cannot even
 * be stat'ed. This script replaces every symlink under
 * .next/standalone/node_modules with a real copy of its target so the
 * standalone bundle is genuinely self-contained.
 *
 * Idempotent: safe to run repeatedly; exits quietly if the bundle is absent.
 */

import * as fs from "node:fs";
import * as path from "node:path";

const root = path.resolve(process.cwd(), ".next", "standalone");
if (!fs.existsSync(root)) {
  console.log("[standalone-deref] .next/standalone not found, skipping.");
  process.exit(0);
}

let replaced = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      // Resolve the link target manually instead of fs.realpathSync(): on
      // Windows, stat-ing through certain reparse points can fail with EPERM
      // even though the target itself is perfectly accessible.
      const linkTarget = fs.readlinkSync(full);
      const real = path.isAbsolute(linkTarget)
        ? linkTarget
        : path.resolve(path.dirname(full), linkTarget);
      fs.rmSync(full, { recursive: true, force: true });
      fs.cpSync(real, full, { recursive: true });
      replaced += 1;
      // The copy may itself contain links (pnpm nests them); re-walk it.
      if (fs.statSync(full).isDirectory()) walk(full);
    } else if (entry.isDirectory()) {
      walk(full);
    }
  }
}

// pnpm links live under node_modules; dereference the whole tree to be safe.
walk(root);

// Verify no links remain (guard against exotic link types).
let remaining = 0;
(function count(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) remaining += 1;
    else if (entry.isDirectory()) count(full);
  }
})(root);

console.log(`[standalone-deref] replaced ${replaced} symlink(s); ${remaining} remaining.`);
if (remaining > 0) process.exit(1);
