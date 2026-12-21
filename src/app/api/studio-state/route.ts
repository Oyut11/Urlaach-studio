import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";

import { resolveSafeStoragePath, storageRoot } from "@/generation/storage";

/**
 * Persists full studio state (projects, activeProjectId, @Elements, storyboards,
 * gallery history, folder assignments, and trash) atomically to
 * `.urlaach-storage/studio-state.json`. Backward-compatible with v1 files.
 */
export async function GET(): Promise<NextResponse> {
  try {
    const filePath = resolveSafeStoragePath(["studio-state.json"]);
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ exists: false });
    }
    return NextResponse.json({ exists: true, ...(parsed as Record<string, unknown>) });
  } catch {
    return NextResponse.json({ exists: false });
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  let tmpPath = "";
  try {
    const payload = (await request.json()) as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return NextResponse.json({ error: "Invalid studio state payload" }, { status: 400 });
    }

    const body = payload as Record<string, unknown>;
    const rootDir = storageRoot();
    await mkdir(rootDir, { recursive: true });

    const filePath = resolveSafeStoragePath(["studio-state.json"]);
    tmpPath = resolveSafeStoragePath([`studio-state.${randomUUID().slice(0, 8)}.tmp`]);

    const record = {
      schema: "urlaach.studio-state.v2",
      savedAt: new Date().toISOString(),
      ...(typeof body.activeProjectId === "string" ? { activeProjectId: body.activeProjectId } : {}),
      ...(Array.isArray(body.projects) ? { projects: body.projects } : {}),
      ...(Array.isArray(body.elements) ? { elements: body.elements } : {}),
      ...(body.shotsByProject && typeof body.shotsByProject === "object"
        ? { shotsByProject: body.shotsByProject }
        : {}),
      ...(Array.isArray(body.history) ? { history: body.history } : {}),
      ...(body.folderByRunId && typeof body.folderByRunId === "object"
        ? { folderByRunId: body.folderByRunId }
        : {}),
      ...(Array.isArray(body.trashedIds) ? { trashedIds: body.trashedIds } : {}),
      ...(body.chaptersByProject && typeof body.chaptersByProject === "object"
        ? { chaptersByProject: body.chaptersByProject }
        : {}),
      ...(body.activeChapterByProject && typeof body.activeChapterByProject === "object"
        ? { activeChapterByProject: body.activeChapterByProject }
        : {}),
      ...(body.worldLockByProject && typeof body.worldLockByProject === "object"
        ? { worldLockByProject: body.worldLockByProject }
        : {}),
      ...(body.masterSettingsByProject && typeof body.masterSettingsByProject === "object"
        ? { masterSettingsByProject: body.masterSettingsByProject }
        : {}),
      ...(Array.isArray(body.chatSessions) ? { chatSessions: body.chatSessions } : {}),
      ...(typeof body.activeChatId === "string" ? { activeChatId: body.activeChatId } : {}),
      ...(Array.isArray(body.directorSessions) ? { directorSessions: body.directorSessions } : {}),
      ...(typeof body.activeDirectorSessionId === "string"
        ? { activeDirectorSessionId: body.activeDirectorSessionId }
        : {}),
      ...(body.agentMemory && typeof body.agentMemory === "object"
        ? { agentMemory: body.agentMemory }
        : {}),
    };

    await writeFile(tmpPath, JSON.stringify(record, null, 2), "utf8");
    await rename(tmpPath, filePath);
    tmpPath = "";

    return NextResponse.json({ ok: true, schema: record.schema, savedAt: record.savedAt });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to save studio state";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (tmpPath) {
      await unlink(tmpPath).catch(() => {});
    }
  }
}
