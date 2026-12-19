import { NextResponse } from "next/server";

import { saveUploadBytes } from "@/generation/storage";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp4",
  "audio/webm",
  "audio/ogg",
]);

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file field" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "File is empty" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File exceeds 100 MB limit" }, { status: 413 });
    }
    if (file.type && !ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json({ error: `Unsupported file type: ${file.type}` }, { status: 415 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const saved = await saveUploadBytes(bytes, file.name || "upload.bin", file.type || "application/octet-stream");
    return NextResponse.json({ url: saved.url });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
