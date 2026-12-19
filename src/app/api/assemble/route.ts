import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

import { resolveSafePublicMediaPath, resolveSafeStoragePath } from "@/generation/storage";

const execFileAsync = promisify(execFile);

function localFileFromMediaUrl(url: string): string {
  const prefix = "/api/media/";
  if (!url.startsWith(prefix)) {
    throw new Error(`Only local /api/media/ files can be assembled: ${url}`);
  }
  const rel = url.slice(prefix.length).split("?")[0] ?? "";
  const segments = rel.split("/").filter(Boolean).map(decodeURIComponent);
  return resolveSafePublicMediaPath(segments);
}

/** Local FFmpeg + Pillow master assembler: multi-shot concat, per-shot voice acting, BGM ducking, LUFS mastering, Mongolian subtitles, and AI metadata stripping. */
export async function POST(request: Request): Promise<NextResponse> {
  const specPath = path.join(os.tmpdir(), `urlaach-asm-spec-${randomUUID().slice(0, 8)}.json`);
  try {
    const body = (await request.json()) as {
      videoUrls?: string[];
      shots?: Array<{ videoUrl: string; subtitle?: string; voiceAudioUrl?: string }>;
      voiceoverUrl?: string;
      bgmUrl?: string;
      targetLufs?: number;
      aspectRatio?: string;
    };

    const rawShots =
      Array.isArray(body.shots) && body.shots.length > 0
        ? body.shots.filter((s) => typeof s.videoUrl === "string" && s.videoUrl.startsWith("/api/media/"))
        : (body.videoUrls ?? [])
            .filter((u): u is string => typeof u === "string" && u.startsWith("/api/media/"))
            .map((videoUrl) => ({ videoUrl, subtitle: "", voiceAudioUrl: undefined }));

    if (rawShots.length === 0) {
      return NextResponse.json(
        { error: "No local rendered videos available to assemble." },
        { status: 400 },
      );
    }

    await mkdir(resolveSafeStoragePath(["outputs"]), { recursive: true });
    const outName = `urlaach-master-${randomUUID().slice(0, 10)}.mp4`;
    const outPath = resolveSafeStoragePath(["outputs", outName]);

    const voiceoverPath =
      typeof body.voiceoverUrl === "string" && body.voiceoverUrl.startsWith("/api/media/")
        ? localFileFromMediaUrl(body.voiceoverUrl)
        : null;
    const bgmPath =
      typeof body.bgmUrl === "string" && body.bgmUrl.startsWith("/api/media/")
        ? localFileFromMediaUrl(body.bgmUrl)
        : null;

    const spec = {
      shots: rawShots.map((s) => ({
        videoPath: localFileFromMediaUrl(s.videoUrl),
        subtitle: s.subtitle ?? "",
        voiceAudioPath:
          typeof s.voiceAudioUrl === "string" && s.voiceAudioUrl.startsWith("/api/media/")
            ? localFileFromMediaUrl(s.voiceAudioUrl)
            : null,
      })),
      voiceoverPath,
      bgmPath,
      targetLufs: typeof body.targetLufs === "number" ? body.targetLufs : -14.0,
      aspectRatio: body.aspectRatio || "9:16",
      outPath,
    };

    await writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");
    const appRoot = process.env.URLAACH_APP_ROOT?.trim() || process.cwd();
    const scriptPath = path.join(/*turbopackIgnore: true*/ appRoot, "scripts", "assemble_master.py");
    await execFileAsync("python", [scriptPath, specPath], { timeout: 180_000 });

    return NextResponse.json({ url: `/api/media/outputs/${outName}` });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Assembly failed";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    await unlink(specPath).catch(() => {});
  }
}
