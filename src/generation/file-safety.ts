/**
 * Shared pure-TypeScript upload safety validator (runs identically in browser and Node.js).
 * Single source of truth for extension allowlists, double-extension blocking,
 * magic-byte inspection, PDF active-content detection, and ZIP/DOCX macro screening.
 *
 * Honest limitation: Pure JS header/content inspection is defense-in-depth, not a
 * full signature-based antivirus engine against zero-days or encrypted malware blobs.
 */

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

export const INLINE_MEDIA_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".mp4",
  ".mov",
  ".webm",
  ".mkv",
  ".wav",
  ".mp3",
  ".m4a",
  ".ogg",
]);

export const DOCUMENT_EXTS = new Set([
  ".pdf",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".srt",
  ".vtt",
  ".docx",
  ".epub",
]);

export const ALLOWED_UPLOAD_EXTS = new Set<string>([
  ...INLINE_MEDIA_EXTS,
  ...DOCUMENT_EXTS,
]);

export const BLOCKED_EXTS = new Set([
  ".exe",
  ".dll",
  ".bat",
  ".cmd",
  ".ps1",
  ".psm1",
  ".vbs",
  ".vbe",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".tsx",
  ".msi",
  ".msp",
  ".scr",
  ".sh",
  ".bash",
  ".zsh",
  ".hta",
  ".com",
  ".jar",
  ".pif",
  ".reg",
  ".wsf",
  ".wsh",
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".xhtml",
  ".xml",
  ".php",
  ".py",
  ".rb",
]);

export const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-matroska",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/webm",
  "audio/ogg",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "text/vtt",
  "application/json",
  "application/x-subrip",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/epub+zip",
  "application/octet-stream",
]);

export const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ogg": "audio/ogg",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".srt": "text/plain; charset=utf-8",
  ".vtt": "text/vtt; charset=utf-8",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".epub": "application/epub+zip",
};

export const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
  "video/x-matroska": ".mkv",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/mpeg": ".mp3",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/webm": ".webm",
  "audio/ogg": ".ogg",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/markdown": ".md",
  "text/csv": ".csv",
  "text/vtt": ".vtt",
  "application/json": ".json",
  "application/x-subrip": ".srt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/epub+zip": ".epub",
};

export const ACCEPT_UPLOAD_ATTR = Array.from(ALLOWED_UPLOAD_EXTS).join(",");
export const ACCEPT_IMAGE_ATTR = ".png,.jpg,.jpeg,.webp,.gif";
export const ACCEPT_VIDEO_ATTR = ".mp4,.mov,.webm,.mkv";
export const ACCEPT_AUDIO_ATTR = ".wav,.mp3,.m4a,.ogg";
export const ACCEPT_DOCUMENT_ATTR = ".pdf,.docx,.epub,.md,.txt,.csv,.json,.srt,.vtt";

export type SafetyCheckResult =
  | { ok: true; ext: string; mime: string; category: "media" | "document" }
  | { ok: false; code: string; reason: string; reasonMn: string };

export function extractExt(fileName: string): string {
  const clean = fileName.trim().split(/[\\/]/).pop() ?? "";
  const idx = clean.lastIndexOf(".");
  if (idx <= 0 || idx === clean.length - 1) return "";
  return clean.slice(idx).toLowerCase();
}

function hasBlockedInnerExtension(fileName: string): string | null {
  const base = fileName.trim().split(/[\\/]/).pop()?.toLowerCase() ?? "";
  const parts = base.split(".");
  if (parts.length < 3) return null;
  // Check every trailing and inner segment (e.g., brief.pdf.exe or script.exe.png)
  for (let i = 1; i < parts.length; i++) {
    const seg = `.${parts[i]}`;
    if (BLOCKED_EXTS.has(seg)) return seg;
  }
  return null;
}

function startsWithBytes(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiSlice(bytes: Uint8Array, start: number, end: number): string {
  const limit = Math.min(bytes.length, end);
  let out = "";
  for (let i = Math.max(0, start); i < limit; i++) {
    const c = bytes[i]!;
    out += c >= 9 && c <= 126 ? String.fromCharCode(c) : " ";
  }
  return out;
}

function isExecutableBinary(bytes: Uint8Array): string | null {
  // Windows PE / MZ
  if (startsWithBytes(bytes, [0x4d, 0x5a])) return "Windows executable (PE/MZ)";
  // Linux ELF
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) return "ELF executable";
  // macOS Mach-O (32/64/fat)
  if (
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe])
  ) {
    return "Mach-O executable";
  }
  // Shell script shebang
  if (startsWithBytes(bytes, [0x23, 0x21])) return "Shell script (#!)";
  return null;
}

function looksLikeMarkupOrScript(bytes: Uint8Array): boolean {
  const head = asciiSlice(bytes, 0, 256).trimStart().toLowerCase();
  if (head.startsWith("<!doctype html") || head.startsWith("<html") || head.startsWith("<script")) {
    return true;
  }
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) {
    return true;
  }
  return false;
}

function matchesBinarySignature(ext: string, bytes: Uint8Array): boolean {
  switch (ext) {
    case ".png":
      return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".jpg":
    case ".jpeg":
      return startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    case ".gif":
      return asciiSlice(bytes, 0, 6) === "GIF87a" || asciiSlice(bytes, 0, 6) === "GIF89a";
    case ".webp":
      return asciiSlice(bytes, 0, 4) === "RIFF" && asciiSlice(bytes, 8, 12) === "WEBP";
    case ".mp4":
    case ".mov":
    case ".m4a":
      return asciiSlice(bytes, 4, 8) === "ftyp" || asciiSlice(bytes, 4, 8) === "moov" || asciiSlice(bytes, 4, 8) === "wide";
    case ".webm":
    case ".mkv":
      return startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3]);
    case ".wav":
      return asciiSlice(bytes, 0, 4) === "RIFF" && asciiSlice(bytes, 8, 12) === "WAVE";
    case ".mp3":
      return (
        asciiSlice(bytes, 0, 3) === "ID3" ||
        (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
      );
    case ".ogg":
      return asciiSlice(bytes, 0, 4) === "OggS";
    case ".pdf":
      return asciiSlice(bytes, 0, 5) === "%PDF-";
    case ".docx":
    case ".epub":
      return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]);
    default:
      return true;
  }
}

const PDF_RISKY_MARKERS = [
  "/JavaScript",
  "/JS ",
  "/JS(",
  "/JS<",
  "/OpenAction",
  "/Launch",
  "/EmbeddedFile",
  "/AA ",
  "/AA<<",
];

function scanPdfActiveContent(bytes: Uint8Array): string | null {
  // Scan up to first 4 MB (covers typical briefs & scripts cleanly without stalling UI)
  const cap = Math.min(bytes.length, 4 * 1024 * 1024);
  const decoder = new TextDecoder("latin1");
  const text = decoder.decode(bytes.subarray(0, cap));
  for (const marker of PDF_RISKY_MARKERS) {
    if (text.includes(marker)) {
      return marker.trim();
    }
  }
  return null;
}

const ZIP_INNER_BLOCKED_EXTS = new Set(
  [...BLOCKED_EXTS].filter((ext) => ext !== ".xml"),
);

const EPUB_INNER_BLOCKED_EXTS = new Set(
  [...BLOCKED_EXTS].filter((ext) => ext !== ".xml" && ext !== ".xhtml" && ext !== ".html" && ext !== ".htm"),
);

/**
 * Inspects ZIP central-directory & local file headers inside a .docx or .epub buffer to block
 * Office VBA macros (vbaProject.bin), embedded executables, or path traversal entries.
 */
function scanZipDocumentArchive(bytes: Uint8Array, isEpub = false): string | null {
  const blocked = isEpub ? EPUB_INNER_BLOCKED_EXTS : ZIP_INNER_BLOCKED_EXTS;
  const decoder = new TextDecoder("latin1");
  const cap = Math.min(bytes.length, 8 * 1024 * 1024);
  const view = new DataView(bytes.buffer, bytes.byteOffset, cap);
  let offset = 0;

  while (offset + 30 <= cap) {
    const sig = view.getUint32(offset, true);
    if (sig === 0x04034b50) {
      // Local file header
      const compressedSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const nameStart = offset + 30;
      const nameEnd = nameStart + nameLen;
      if (nameEnd > cap) break;
      const name = decoder.decode(bytes.subarray(nameStart, nameEnd)).toLowerCase();
      if (name.includes("vbaproject.bin") || name.includes("activex/")) {
        return "Office macro or ActiveX content";
      }
      if (name.includes("../") || name.includes("..\\")) {
        return "Archive path traversal entry";
      }
      const entryExt = extractExt(name);
      if (entryExt && blocked.has(entryExt)) {
        return `Embedded executable/script (${entryExt})`;
      }
      const next = nameEnd + extraLen + compressedSize;
      if (next <= offset) break;
      offset = next;
    } else if (sig === 0x02014b50) {
      // Central directory header (also scan filenames for data-descriptor ZIPs)
      if (offset + 46 > cap) break;
      const nameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const nameStart = offset + 46;
      const nameEnd = nameStart + nameLen;
      if (nameEnd > cap) break;
      const name = decoder.decode(bytes.subarray(nameStart, nameEnd)).toLowerCase();
      if (name.includes("vbaproject.bin") || name.includes("activex/")) {
        return "Office macro or ActiveX content";
      }
      const entryExt = extractExt(name);
      if (entryExt && blocked.has(entryExt)) {
        return `Embedded executable/script (${entryExt})`;
      }
      offset = nameEnd + extraLen + commentLen;
    } else {
      offset += 1;
    }
  }
  return null;
}

/** Checks filename, size, MIME, magic bytes, PDF active content, and DOCX macros. */
export function validateUploadMetaAndBytes(input: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}): SafetyCheckResult {
  const { fileName, mimeType, sizeBytes, bytes } = input;
  const cleanName = fileName.trim();
  const normalizedMime = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";

  if (!sizeBytes || sizeBytes <= 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      reason: "File is empty.",
      reasonMn: "Файл хоосон байна.",
    };
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      code: "TOO_LARGE",
      reason: "File exceeds the 100 MB limit.",
      reasonMn: "Файлын хэмжээ 100 MB хязгаараас хэтэрсэн байна.",
    };
  }

  const innerBlocked = hasBlockedInnerExtension(cleanName);
  if (innerBlocked) {
    return {
      ok: false,
      code: "DOUBLE_EXT_BLOCKED",
      reason: `Blocked disguised extension (${innerBlocked}).`,
      reasonMn: `Сэжигтэй давхар өргөтгөлтэй (${innerBlocked}) файлыг хориглолоо.`,
    };
  }

  let ext = extractExt(cleanName);
  if (ext && BLOCKED_EXTS.has(ext)) {
    return {
      ok: false,
      code: "EXT_BLOCKED",
      reason: `Executable or script type (${ext}) is not allowed.`,
      reasonMn: `Аюулгүй байдлын үүднээс ${ext} төрлийн файлыг хориглолоо.`,
    };
  }

  if (!ext && normalizedMime && EXT_BY_MIME[normalizedMime]) {
    ext = EXT_BY_MIME[normalizedMime]!;
  }

  if (!ext || !ALLOWED_UPLOAD_EXTS.has(ext)) {
    return {
      ok: false,
      code: "EXT_UNSUPPORTED",
      reason: `Unsupported file type (${ext || normalizedMime || "unknown"}).`,
      reasonMn: `Энэ файлын төрлийг (${ext || "тодорхойгүй"}) дэмжихгүй байна.`,
    };
  }

  if (normalizedMime && !ALLOWED_MIME_TYPES.has(normalizedMime)) {
    return {
      ok: false,
      code: "MIME_BLOCKED",
      reason: `Unsupported MIME type (${normalizedMime}).`,
      reasonMn: `Файлын MIME төрлийг (${normalizedMime}) дэмжихгүй байна.`,
    };
  }

  const execHit = isExecutableBinary(bytes);
  if (execHit) {
    return {
      ok: false,
      code: "MAGIC_EXECUTABLE",
      reason: `Blocked disguised ${execHit}.`,
      reasonMn: `Зүсээ хувиргасан програм (${execHit}) илэрсэн тул хориглолоо.`,
    };
  }

  if (INLINE_MEDIA_EXTS.has(ext) || ext === ".pdf" || ext === ".docx") {
    if (looksLikeMarkupOrScript(bytes)) {
      return {
        ok: false,
        code: "MARKUP_DISGUISED",
        reason: "HTML/SVG script content disguised as media or document.",
        reasonMn: "Зураг, баримт бичгийн нэртэй HTML/SVG скрипт илэрлээ.",
      };
    }
    if (!matchesBinarySignature(ext, bytes)) {
      return {
        ok: false,
        code: "MAGIC_MISMATCH",
        reason: `File contents do not match the ${ext} format.`,
        reasonMn: `Файлын дотоод бүтэц ${ext} өргөтгөлтэйгээ таарахгүй байна.`,
      };
    }
  }

  if (ext === ".pdf") {
    const marker = scanPdfActiveContent(bytes);
    if (marker) {
      return {
        ok: false,
        code: "PDF_ACTIVE_CONTENT",
        reason: `PDF contains active or auto-execute content (${marker}).`,
        reasonMn: `PDF файл дотор автоматаар ажиллах скрипт (${marker}) илэрлээ.`,
      };
    }
  }

  if (ext === ".docx" || ext === ".epub") {
    const hit = scanZipDocumentArchive(bytes, ext === ".epub");
    if (hit) {
      const label = ext === ".epub" ? "EPUB" : "DOCX";
      return {
        ok: false,
        code: ext === ".epub" ? "EPUB_UNSAFE" : "DOCX_UNSAFE",
        reason: `${label} rejected: ${hit}.`,
        reasonMn: `${label} файл дотор эрсдэлтэй контент илэрлээ (${hit}).`,
      };
    }
  }

  if (ext === ".json") {
    const head = asciiSlice(bytes, 0, 512).trimStart();
    if (head.startsWith("<")) {
      return {
        ok: false,
        code: "JSON_INVALID_MARKUP",
        reason: "JSON file begins with HTML/XML markup.",
        reasonMn: "JSON файл нь HTML/XML кодоор эхэлж байна.",
      };
    }
  }

  return {
    ok: true,
    ext,
    mime: MIME_BY_EXT[ext] ?? "application/octet-stream",
    category: INLINE_MEDIA_EXTS.has(ext) ? "media" : "document",
  };
}

export function isInlineSafeMediaExt(ext: string): boolean {
  return INLINE_MEDIA_EXTS.has(ext.toLowerCase());
}
