"use client";

import {
  extractExt,
  validateUploadMetaAndBytes,
  type SafetyCheckResult,
} from "./file-safety";

export type BrowserScanReport = {
  result: SafetyCheckResult;
  sha256: string | null;
  fileName: string;
  sizeBytes: number;
};

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string | null> {
  if (typeof crypto === "undefined" || !crypto.subtle) return null;
  try {
    const digest = await crypto.subtle.digest("SHA-256", buffer);
    const bytes = new Uint8Array(digest);
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i]!.toString(16).padStart(2, "0");
    }
    return hex;
  } catch {
    return null;
  }
}

/**
 * Runs 100% inside the browser before any file bytes leave the client.
 * Inspects full bytes for PDFs/DOCX (<= 8 MB) and leading magic bytes for large media.
 */
export async function scanFileInBrowser(file: File): Promise<BrowserScanReport> {
  const ext = extractExt(file.name);
  const needsDeepScan = ext === ".pdf" || ext === ".docx";
  const sliceLimit = needsDeepScan ? 8 * 1024 * 1024 : 4096;

  const buffer = await file.slice(0, Math.min(file.size, sliceLimit)).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  const result = validateUploadMetaAndBytes({
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    bytes,
    fullContentAvailable: file.size <= sliceLimit,
  });

  // Compute local SHA-256 only for moderately sized files (avoids stalling on 90 MB videos)
  const sha256 =
    result.ok && file.size <= 25 * 1024 * 1024
      ? await computeSha256Hex(await file.arrayBuffer())
      : null;

  return {
    result,
    sha256,
    fileName: file.name,
    sizeBytes: file.size,
  };
}
