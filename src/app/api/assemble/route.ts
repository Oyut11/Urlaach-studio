import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

import { resolveSafePublicMediaPath, resolveSafeStoragePath } from "@/generation/storage";

const execFileAsync = promisify(execFile);

type AssembleMode = "shots" | "chapter" | "master_stitch";
type MasterTransition = "cut" | "fade" | "dip_black";

function localFileFromMediaUrl(url: string): string {
  const prefix = "/api/media/";
  if (!url.startsWith(prefix)) {
    throw new Error(`Only local /api/media/ files can be assembled: ${url}`);
  }
  const rel = url.slice(prefix.length).split("?")[0] ?? "";
  const segments = rel.split("/").filter(Boolean).map(decodeURIComponent);
  return resolveSafePublicMediaPath(segments);
}

function clampLufs(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(-24, Math.min(-10, n));
}

/**
 * Local FFmpeg + Pillow assembler supporting:
 * - mode="shots" (default): legacy single-lane assembly
 * - mode="chapter": Stage A bounded 1-minute chapter assembly (6-12 clips)
 * - mode="master_stitch": Stage B fast deterministic stitch of assembled chapter MP4s
 * All modes strip AI provenance metadata (-map_metadata -1 -map_chapters -1) and verify via ffprobe.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const specPath = path.join(os.tmpdir(), `urlaach-asm-spec-${randomUUID().slice(0, 8)}.json`);
  try {
    const body = (await request.json()) as {
      mode?: AssembleMode;
      chapterId?: string;
      videoUrls?: string[];
      chapterVideoUrls?: string[];
      shots?: Array<{
        videoUrl: string;
        subtitle?: string;
        voiceAudioUrl?: string;
        voiceActorId?: string;
        duration?: number;
      }>;
      voiceoverUrl?: string;
      bgmUrl?: string;
      transition?: MasterTransition;
      transitionDurationSec?: number;
      targetLufs?: number;
      targetDuration?: number;
      aspectRatio?: string;
      resolution?: "720p" | "1080p" | "4K";
      dynamicRange?: "standard" | "hdr" | "dolby_vision";
    };

    const resolution =
      body.resolution === "720p" || body.resolution === "4K" ? body.resolution : "1080p";
    const dynamicRange =
      body.dynamicRange === "hdr" || body.dynamicRange === "dolby_vision"
        ? body.dynamicRange
        : "standard";

    const mode: AssembleMode =
      body.mode === "chapter" || body.mode === "master_stitch" ? body.mode : "shots";

    await mkdir(resolveSafeStoragePath(["outputs"]), { recursive: true });
    const appRoot = process.env.URLAACH_APP_ROOT?.trim() || process.cwd();
    const scriptPath = path.join(/*turbopackIgnore: true*/ appRoot, "scripts", "assemble_master.py");

    const bgmPath =
      typeof body.bgmUrl === "string" && body.bgmUrl.startsWith("/api/media/")
        ? localFileFromMediaUrl(body.bgmUrl)
        : null;

    const pythonBin = process.env.URLAACH_PYTHON?.trim() || "python";

    const execAssembler = async (
      timeoutMs: number,
    ): Promise<{
      duration: number | null;
      metadataClean: boolean;
      audioReport?: unknown;
      warnings?: string[];
    }> => {
      let stdout = "";
      try {
        const res = await execFileAsync(pythonBin, [scriptPath, specPath], {
          timeout: timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
        });
        stdout = res.stdout ?? "";
      } catch (caught) {
        const err = caught as { stderr?: string; message?: string };
        const detail = (err.stderr || err.message || "FFmpeg assembly script failed").trim();
        throw new Error(detail.slice(-800));
      }
      const trimmed = stdout.trim();
      let result: {
        duration?: unknown;
        metadataClean?: unknown;
        audioReport?: unknown;
        warnings?: unknown;
      };
      try {
        result = JSON.parse(trimmed || "{}") as typeof result;
      } catch {
        throw new Error(`Invalid assembler output: ${trimmed.slice(0, 300) || "(empty)"}`);
      }
      return {
        duration: typeof result.duration === "number" ? result.duration : null,
        metadataClean: result.metadataClean === true,
        audioReport: result.audioReport,
        warnings: Array.isArray(result.warnings)
          ? result.warnings.filter((w): w is string => typeof w === "string")
          : undefined,
      };
    };

    // ---------- Stage B: Two-Stage Full Master Stitch ----------
    if (mode === "master_stitch") {
      const rawUrls = (body.chapterVideoUrls ?? []).filter(
        (u): u is string => typeof u === "string" && u.startsWith("/api/media/"),
      );
      if (rawUrls.length === 0) {
        return NextResponse.json(
          { error: "No assembled chapter videos available to stitch." },
          { status: 400 },
        );
      }
      if (rawUrls.length > 15) {
        return NextResponse.json(
          { error: "Master stitch supports at most 15 chapters per render." },
          { status: 400 },
        );
      }

      const chapterVideoPaths = rawUrls.map(localFileFromMediaUrl);
      const transition: MasterTransition =
        body.transition === "cut" || body.transition === "dip_black" ? body.transition : "fade";
      const transitionDurationSec = Math.max(
        0.1,
        Math.min(1.5, Number(body.transitionDurationSec) || 0.4),
      );
      const outName = `urlaach-full-master-${randomUUID().slice(0, 10)}.mp4`;
      const outPath = resolveSafeStoragePath(["outputs", outName]);

      const spec = {
        mode: "master_stitch",
        chapterVideoPaths,
        transition,
        transitionDurationSec,
        bgmPath,
        targetLufs: clampLufs(body.targetLufs, -16.0),
        aspectRatio: body.aspectRatio || "16:9",
        resolution,
        dynamicRange,
        outPath,
      };

      await writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");
      const result = await execAssembler(300_000);
      return NextResponse.json({
        url: `/api/media/outputs/${outName}`,
        duration: result.duration,
        metadataClean: result.metadataClean,
      });
    }

    // ---------- Stage A ("chapter") & Legacy ("shots") Assembly ----------
    const rawShots =
      Array.isArray(body.shots) && body.shots.length > 0
        ? body.shots.filter((s) => typeof s.videoUrl === "string" && s.videoUrl.startsWith("/api/media/"))
        : (body.videoUrls ?? [])
            .filter((u): u is string => typeof u === "string" && u.startsWith("/api/media/"))
            .map((videoUrl) => ({
              videoUrl,
              subtitle: "",
              voiceAudioUrl: undefined as string | undefined,
              voiceActorId: undefined as string | undefined,
              duration: undefined as number | undefined,
            }));

    if (rawShots.length === 0) {
      return NextResponse.json(
        { error: "No local rendered videos available to assemble." },
        { status: 400 },
      );
    }

    const safeChId = (body.chapterId || "chapter")
      .replace(/[^a-zA-Z0-9_-]+/g, "")
      .slice(0, 28);
    const outName =
      mode === "chapter"
        ? `urlaach-ch-${safeChId || "1"}-${randomUUID().slice(0, 8)}.mp4`
        : `urlaach-master-${randomUUID().slice(0, 10)}.mp4`;
    const outPath = resolveSafeStoragePath(["outputs", outName]);

    const voiceoverPath =
      typeof body.voiceoverUrl === "string" && body.voiceoverUrl.startsWith("/api/media/")
        ? localFileFromMediaUrl(body.voiceoverUrl)
        : null;

    const spec = {
      mode,
      shots: rawShots.map((s) => ({
        videoPath: localFileFromMediaUrl(s.videoUrl),
        subtitle: s.subtitle ?? "",
        voiceAudioPath:
          typeof s.voiceAudioUrl === "string" && s.voiceAudioUrl.startsWith("/api/media/")
            ? localFileFromMediaUrl(s.voiceAudioUrl)
            : null,
        voiceActorId:
          typeof s.voiceActorId === "string" && s.voiceActorId.trim()
            ? s.voiceActorId.trim()
            : null,
        durationSec:
          typeof s.duration === "number" && Number.isFinite(s.duration) && s.duration > 0
            ? Math.min(30, s.duration)
            : null,
      })),
      voiceoverPath,
      bgmPath,
      targetLufs: clampLufs(body.targetLufs, -14.0),
      targetDurationSec:
        typeof body.targetDuration === "number" &&
        Number.isFinite(body.targetDuration) &&
        body.targetDuration >= 4
          ? Math.min(600, body.targetDuration)
          : null,
      aspectRatio: body.aspectRatio || "9:16",
      resolution,
      dynamicRange,
      ttsJobsDir: resolveSafeStoragePath(["jobs"]),
      outPath,
    };

    await writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");
    const result = await execAssembler(180_000);

    return NextResponse.json({
      url: `/api/media/outputs/${outName}`,
      duration: result.duration,
      metadataClean: result.metadataClean,
      audioReport: result.audioReport ?? null,
      warnings: result.warnings ?? [],
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Assembly failed";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    await unlink(specPath).catch(() => {});
  }
}
