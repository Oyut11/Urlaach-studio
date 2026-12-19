import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

import { mimeForPath, resolveSafePublicMediaPath } from "@/generation/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  try {
    const { path: segments } = await context.params;
    const filePath = resolveSafePublicMediaPath(segments);
    const bytes = await readFile(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": mimeForPath(filePath),
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
