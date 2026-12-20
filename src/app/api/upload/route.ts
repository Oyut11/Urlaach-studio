import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

import {
  MAX_UPLOAD_BYTES,
  validateUploadMetaAndBytes,
} from "@/generation/file-safety";
import { saveUploadBytes } from "@/generation/storage";

const execFileAsync = promisify(execFile);
const MAX_EXTRACTED_CHARS = 24_000;
const PLAIN_TEXT_EXTS = new Set([".txt", ".md", ".csv", ".json", ".srt", ".vtt"]);

async function extractDocumentText(
  bytes: Uint8Array,
  ext: string,
  absPath: string,
): Promise<string | undefined> {
  if (PLAIN_TEXT_EXTS.has(ext)) {
    const raw = Buffer.from(bytes).toString("utf8").replace(/^\uFEFF/, "").trim();
    return raw ? raw.slice(0, MAX_EXTRACTED_CHARS) : undefined;
  }
  if (ext === ".docx" || ext === ".pdf") {
    try {
      const appRoot = process.env.URLAACH_APP_ROOT?.trim() || process.cwd();
      const scriptPath = path.join(/*turbopackIgnore: true*/ appRoot, "scripts", "extract_text.py");
      const pythonBin = process.env.URLAACH_PYTHON?.trim() || "python";
      const { stdout } = await execFileAsync(pythonBin, [scriptPath, absPath], {
        timeout: 12_000,
        maxBuffer: 2 * 1024 * 1024,
      });
      const parsed = JSON.parse(stdout || "{}") as { text?: unknown };
      if (typeof parsed.text === "string" && parsed.text.trim()) {
        return parsed.text.trim().slice(0, MAX_EXTRACTED_CHARS);
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file field" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Файл хоосон байна." }, { status: 400 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Файлын хэмжээ 100 MB хязгаараас хэтэрсэн байна." },
        { status: 413 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const check = validateUploadMetaAndBytes({
      fileName: file.name || "upload.bin",
      mimeType: file.type || "",
      sizeBytes: bytes.byteLength,
      bytes,
    });

    if (!check.ok) {
      const status =
        check.code === "TOO_LARGE"
          ? 413
          : check.code === "EMPTY_FILE"
            ? 400
            : 415;
      return NextResponse.json(
        { error: check.reasonMn, code: check.code, detail: check.reason },
        { status },
      );
    }

    const saved = await saveUploadBytes(
      bytes,
      file.name || `upload${check.ext}`,
      check.mime,
      check.ext,
    );
    const extractedText =
      check.category === "document"
        ? await extractDocumentText(bytes, check.ext, saved.filePath)
        : undefined;

    return NextResponse.json({
      url: saved.url,
      ext: check.ext,
      category: check.category,
      ...(extractedText ? { extractedText } : {}),
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
