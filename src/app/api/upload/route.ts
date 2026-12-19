import { NextResponse } from "next/server";

import {
  MAX_UPLOAD_BYTES,
  validateUploadMetaAndBytes,
} from "@/generation/file-safety";
import { saveUploadBytes } from "@/generation/storage";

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
      fullContentAvailable: true,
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
    return NextResponse.json({
      url: saved.url,
      ext: check.ext,
      category: check.category,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
