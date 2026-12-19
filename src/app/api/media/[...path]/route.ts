import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

import { isInlineSafeMediaExt } from "@/generation/file-safety";
import { mimeForPath, resolveSafePublicMediaPath } from "@/generation/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  try {
    const { path: segments } = await context.params;
    const filePath = resolveSafePublicMediaPath(segments);
    const bytes = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const safeName = path.basename(filePath).replace(/["\r\n]/g, "_");
    const headers: Record<string, string> = {
      "Content-Type": mimeForPath(filePath),
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    if (!isInlineSafeMediaExt(ext)) {
      // Force attachment download for documents so uploaded files can never execute on origin
      headers["Content-Disposition"] = `attachment; filename="${safeName}"`;
      headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
    }
    return new NextResponse(bytes, { status: 200, headers });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
