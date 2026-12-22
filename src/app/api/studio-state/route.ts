import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";

import { mergeProjectsLists, unionStringIds } from "@/generation/project-merge";
import { resolveSafeStoragePath, storageRoot } from "@/generation/storage";

/**
 * Persists full studio state (projects, activeProjectId, @Elements, storyboards,
 * gallery history, folder assignments, and trash) atomically to
 * `.urlaach-storage/studio-state.json`. Backward-compatible with v1 files.
 *
 * Project safety invariant:
 * - Existing projects on disk are NEVER silently dropped by a stale tab or
 *   partial payload; only IDs recorded in `deletedProjectIds` may be removed.
 * - Whenever an explicit deletion removes a project that existed on disk, a
 *   recovery snapshot is saved under `.urlaach-storage/backups/` first.
 */
async function readExistingState(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function GET(): Promise<NextResponse> {
  const filePath = resolveSafeStoragePath(["studio-state.json"]);
  const existing = await readExistingState(filePath);
  if (!existing) {
    return NextResponse.json({ exists: false });
  }
  return NextResponse.json({ exists: true, ...existing });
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
    const existing = await readExistingState(filePath);

    // Reject writes from stale tabs (missing or mismatched baseSavedAt) so a
    // closing tab's pagehide beacon can never silently overwrite newer disk state.
    const existingSavedAt = typeof existing?.savedAt === "string" ? existing.savedAt : undefined;
    const baseSavedAt = typeof body.baseSavedAt === "string" ? body.baseSavedAt : undefined;
    if (existingSavedAt && baseSavedAt !== existingSavedAt) {
      return NextResponse.json(
        { error: "stale_state", savedAt: existingSavedAt },
        { status: 409 },
      );
    }

    const deletedProjectIds = unionStringIds(
      Array.isArray(existing?.deletedProjectIds) ? existing.deletedProjectIds : undefined,
      Array.isArray(body.deletedProjectIds) ? body.deletedProjectIds : undefined,
    );

    const existingProjects = Array.isArray(existing?.projects) ? existing.projects : undefined;
    const incomingProjects = Array.isArray(body.projects) ? body.projects : undefined;
    const mergedProjects = mergeProjectsLists(existingProjects, incomingProjects, deletedProjectIds);

    // If an explicit deletion removes any previously stored project, snapshot before overwriting.
    if (existingProjects) {
      const nextIds = new Set(mergedProjects.map((p) => p.id));
      const removedAny = existingProjects.some((p) => {
        const id = p && typeof p === "object" ? (p as { id?: unknown }).id : undefined;
        return typeof id === "string" && !nextIds.has(id);
      });
      if (removedAny && existing) {
        const backupsDir = resolveSafeStoragePath(["backups"]);
        await mkdir(backupsDir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        const backupPath = resolveSafeStoragePath([
          "backups",
          `studio-state-before-delete-${stamp}.json`,
        ]);
        await writeFile(backupPath, JSON.stringify(existing, null, 2), "utf8");
      }
    }

    // Preserve shotsByProject keys omitted by a stale/partial client payload.
    const existingShots =
      existing?.shotsByProject && typeof existing.shotsByProject === "object"
        ? (existing.shotsByProject as Record<string, unknown>)
        : {};
    const incomingShots =
      body.shotsByProject && typeof body.shotsByProject === "object"
        ? (body.shotsByProject as Record<string, unknown>)
        : undefined;
    const mergedShots = incomingShots ? { ...existingShots, ...incomingShots } : existingShots;

    const existingMaster =
      existing?.masterSettingsByProject && typeof existing.masterSettingsByProject === "object"
        ? (existing.masterSettingsByProject as Record<string, unknown>)
        : {};
    const incomingMaster =
      body.masterSettingsByProject && typeof body.masterSettingsByProject === "object"
        ? (body.masterSettingsByProject as Record<string, unknown>)
        : undefined;
    const mergedMaster = incomingMaster
      ? { ...existingMaster, ...incomingMaster }
      : existingMaster;

    tmpPath = resolveSafeStoragePath([`studio-state.${randomUUID().slice(0, 8)}.tmp`]);

    const record = {
      schema: "urlaach.studio-state.v2",
      savedAt: new Date().toISOString(),
      ...(typeof body.activeProjectId === "string" ? { activeProjectId: body.activeProjectId } : {}),
      ...(mergedProjects.length > 0 ? { projects: mergedProjects } : {}),
      ...(deletedProjectIds.length > 0 ? { deletedProjectIds } : {}),
      ...(Array.isArray(body.elements) ? { elements: body.elements } : {}),
      ...(Object.keys(mergedShots).length > 0 ? { shotsByProject: mergedShots } : {}),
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
      ...(Object.keys(mergedMaster).length > 0 ? { masterSettingsByProject: mergedMaster } : {}),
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

    return NextResponse.json({
      ok: true,
      schema: record.schema,
      savedAt: record.savedAt,
      projectCount: mergedProjects.length,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to save studio state";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (tmpPath) {
      await unlink(tmpPath).catch(() => {});
    }
  }
}
