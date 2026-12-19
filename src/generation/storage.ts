import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  ALLOWED_UPLOAD_EXTS,
  EXT_BY_MIME,
  MIME_BY_EXT,
  extractExt,
} from "./file-safety";
import { stripAiMetadata } from "./media-hygiene";

const PUBLIC_MEDIA_BUCKETS = new Set(["uploads", "outputs"]);
const PUBLIC_MEDIA_EXTS = ALLOWED_UPLOAD_EXTS;

export function storageRoot(): string {
  const configured = process.env.URLAACH_STORAGE_DIR?.trim() || ".urlaach-storage";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configured);
}

export function resolveSafeStoragePath(segments: string[]): string {
  const root = storageRoot();
  if (segments.length === 0) throw new Error("Empty media path");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("/") || seg.includes("\\")) {
      throw new Error("Invalid media path segment");
    }
  }
  const target = path.resolve(root, ...segments);
  const rel = path.relative(root, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("Path escapes storage root");
  }
  return target;
}

export function mimeForPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

function sanitizeFileName(name: string, fallbackExt: string): string {
  const parsed = path.parse(name);
  const base = parsed.name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "media";
  const candidateExt = (extractExt(name) || fallbackExt).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTS.has(candidateExt)) {
    throw new Error(`Disallowed upload extension: ${candidateExt || "unknown"}`);
  }
  return `${randomUUID().slice(0, 12)}-${base}${candidateExt}`;
}

export async function saveUploadBytes(
  bytes: Uint8Array,
  originalName: string,
  mimeType: string,
  forcedExt?: string,
): Promise<{ url: string; filePath: string }> {
  const fallbackExt = forcedExt || EXT_BY_MIME[mimeType.split(";")[0]?.trim().toLowerCase() ?? ""] || ".bin";
  const filename = sanitizeFileName(
    forcedExt ? `${path.parse(originalName).name}${forcedExt}` : originalName,
    fallbackExt,
  );
  const dir = resolveSafeStoragePath(["uploads"]);
  await mkdir(dir, { recursive: true });
  const filePath = resolveSafeStoragePath(["uploads", filename]);
  await writeFile(filePath, bytes);
  return { url: `/api/media/uploads/${filename}`, filePath };
}

export function resolveSafePublicMediaPath(segments: string[]): string {
  if (segments.length !== 2) {
    throw new Error("Invalid public media path");
  }
  const [bucket, filename] = segments;
  if (!bucket || !PUBLIC_MEDIA_BUCKETS.has(bucket) || !filename) {
    throw new Error("Disallowed media bucket");
  }
  const ext = path.extname(filename).toLowerCase();
  if (!PUBLIC_MEDIA_EXTS.has(ext)) {
    throw new Error("Disallowed media file type");
  }
  return resolveSafeStoragePath([bucket, filename]);
}

export async function saveOutputBytes(
  requestId: string,
  bytes: Uint8Array,
  ext: string,
  index = 0,
): Promise<{ url: string; filePath: string }> {
  const safeId = requestId.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const suffix = index > 0 ? `_${index}` : "";
  const cleanExt = ext.startsWith(".") ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
  const cleanedBytes = await stripAiMetadata(bytes, cleanExt);
  const filename = `${safeId}${suffix}${cleanExt}`;
  const dir = resolveSafeStoragePath(["outputs"]);
  await mkdir(dir, { recursive: true });
  const filePath = resolveSafeStoragePath(["outputs", filename]);
  await writeFile(filePath, cleanedBytes);
  return { url: `/api/media/outputs/${filename}`, filePath };
}

export async function writeJobCache(requestId: string, data: unknown): Promise<void> {
  const safeId = requestId.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const dir = resolveSafeStoragePath(["jobs"]);
  await mkdir(dir, { recursive: true });
  const filePath = resolveSafeStoragePath(["jobs", `${safeId}.json`]);
  await writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

export async function readJobCache<T>(requestId: string): Promise<T | null> {
  const safeId = requestId.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const filePath = resolveSafeStoragePath(["jobs", `${safeId}.json`]);
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Converts local `/api/media/...` URLs into inline base64 data URLs for OpenRouter. */
export async function resolveMediaUrlForOpenRouter(url: string): Promise<string> {
  const trimmed = url.trim();
  if (trimmed.startsWith("data:") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  const prefix = "/api/media/";
  if (!trimmed.startsWith(prefix)) {
    throw new Error(`Unsupported media URL: ${trimmed}`);
  }
  const relPath = trimmed.slice(prefix.length).split("?")[0] ?? "";
  const segments = relPath.split("/").filter(Boolean).map(decodeURIComponent);
  const filePath = resolveSafePublicMediaPath(segments);
  const bytes = await readFile(filePath);
  const mime = mimeForPath(filePath);
  return `data:${mime};base64,${bytes.toString("base64")}`;
}
