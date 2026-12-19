import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const STRIPPABLE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov", ".webm", ".mkv"]);

/**
 * Strips all AI provenance, EXIF/XMP/IPTC/C2PA, PNG text chunks, and video
 * container/chapter metadata before an asset is persisted to `.urlaach-storage/outputs/`.
 * Fails loudly instead of silently returning tagged bytes.
 */
export async function stripAiMetadata(bytes: Uint8Array, ext: string): Promise<Uint8Array> {
  const cleanExt = ext.startsWith(".") ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  if (!STRIPPABLE_EXTS.has(cleanExt)) {
    throw new Error(`Unsupported output format for metadata stripping: ${cleanExt}`);
  }

  const token = randomUUID().slice(0, 12);
  const srcPath = path.join(os.tmpdir(), `urlaach-raw-${token}${cleanExt}`);
  const dstPath = path.join(os.tmpdir(), `urlaach-clean-${token}${cleanExt}`);
  const appRoot = process.env.URLAACH_APP_ROOT?.trim() || process.cwd();
  const scriptPath = path.join(/*turbopackIgnore: true*/ appRoot, "scripts", "strip_metadata.py");

  try {
    await writeFile(srcPath, bytes);
    await execFileAsync("python", [scriptPath, srcPath, dstPath], { timeout: 60_000 });
    const cleaned = await readFile(dstPath);
    if (cleaned.byteLength === 0) {
      throw new Error("Metadata stripping produced an empty file");
    }
    return new Uint8Array(cleaned);
  } finally {
    await unlink(srcPath).catch(() => {});
    await unlink(dstPath).catch(() => {});
  }
}
