"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";
import type { StoryboardShot } from "./storyboard";

export type ChapterStatus =
  | "outline"
  | "shots_ready"
  | "keyframes_approved"
  | "videos_ready"
  | "assembled";

export type MasterTransition = "cut" | "fade" | "dip_black";

export type ProjectChapter = {
  id: string;
  index: number; // 0-based
  title: string; // e.g. "Бүлэг 1: Эхлэл"
  summary: string; // 2-3 sentence narrative beat
  targetDuration: number; // typically 45-75s
  status: ChapterStatus;
  continuityFromPrev: boolean;
  chapterVideoUrl?: string; // Stage A assembled 1-min MP4
  estimatedCostUsd?: number;
};

export type ProjectWorldLock = {
  locked: boolean;
  lockedAt?: number;
  elementIds: string[]; // global elements auto-carried to every chapter
  styleNote?: string;
  defaultVoiceActorId?: string;
};

export type ProjectMasterSettings = {
  transition: MasterTransition;
  transitionDurationSec: number;
  targetLufs: number;
  masterVideoUrl?: string;
};

export const EMPTY_CHAPTERS: ProjectChapter[] = [];

export const DEFAULT_WORLD_LOCK: ProjectWorldLock = {
  locked: false,
  elementIds: [],
};

export const DEFAULT_MASTER_SETTINGS: ProjectMasterSettings = {
  transition: "fade",
  transitionDurationSec: 0.4,
  targetLufs: -16,
};

/**
 * Pure lifecycle derivation so chapter badges always reflect verified shot/video state
 * rather than stale manual flags.
 */
export function deriveChapterStatus(
  chapter: Pick<ProjectChapter, "id" | "chapterVideoUrl">,
  projectShots: readonly StoryboardShot[],
): ChapterStatus {
  const chShots = projectShots.filter((s) => s.chapterId === chapter.id);
  if (chShots.length === 0) return "outline";
  if (chapter.chapterVideoUrl) return "assembled";
  if (chShots.every((s) => Boolean(s.videoUrl))) return "videos_ready";
  if (chShots.every((s) => s.keyframeApproved && Boolean(s.keyframeUrl))) {
    return "keyframes_approved";
  }
  return "shots_ready";
}

/**
 * Deterministic render signature for a chapter's ordered shots.
 * Any change to shot membership, order, duration, videoUrl, subtitle, or voiceAudioUrl
 * alters this signature and invalidates the chapter's assembled MP4.
 */
export function chapterRenderSignature(
  projectShots: readonly StoryboardShot[],
  chapterId: string,
): string {
  return projectShots
    .filter((s) => s.chapterId === chapterId)
    .map((s) =>
      [s.id, s.duration, s.videoUrl ?? "", s.subtitle ?? "", s.voiceAudioUrl ?? ""].join("\u001f"),
    )
    .join("\u001e");
}

function reindex(chapters: ProjectChapter[]): ProjectChapter[] {
  return chapters.map((ch, idx) => ({ ...ch, index: idx }));
}

type ChaptersState = {
  chaptersByProject: Record<string, ProjectChapter[]>;
  activeChapterByProject: Record<string, string | null>;
  worldLockByProject: Record<string, ProjectWorldLock>;
  masterSettingsByProject: Record<string, ProjectMasterSettings>;
  setChapters: (projectId: string, chapters: ProjectChapter[]) => void;
  addChapter: (projectId: string, partial?: Partial<Omit<ProjectChapter, "id" | "index">>) => ProjectChapter;
  updateChapter: (projectId: string, chapterId: string, patch: Partial<ProjectChapter>) => void;
  removeChapter: (projectId: string, chapterId: string) => void;
  reorderChapter: (projectId: string, chapterId: string, dir: -1 | 1) => void;
  setActiveChapter: (projectId: string, chapterId: string | null) => void;
  setWorldLock: (projectId: string, lock: ProjectWorldLock) => void;
  patchWorldLock: (projectId: string, patch: Partial<ProjectWorldLock>) => void;
  attachElementToWorld: (projectId: string, elementId: string) => void;
  detachElementFromWorld: (projectId: string, elementId: string) => void;
  setMasterSettings: (projectId: string, patch: Partial<ProjectMasterSettings>) => void;
  clearProjectChapters: (projectId: string, opts?: { preserveWorldLock?: boolean }) => void;
};

export const useChapters = create<ChaptersState>()(
  persist(
    (set) => ({
      chaptersByProject: {},
      activeChapterByProject: {},
      worldLockByProject: {},
      masterSettingsByProject: {},

      setChapters: (projectId, chapters) =>
        set((s) => {
          const normalized = reindex(chapters);
          const currentActive = s.activeChapterByProject[projectId];
          const stillValid = normalized.some((c) => c.id === currentActive);
          return {
            chaptersByProject: { ...s.chaptersByProject, [projectId]: normalized },
            activeChapterByProject: {
              ...s.activeChapterByProject,
              [projectId]: stillValid ? currentActive : (normalized[0]?.id ?? null),
            },
          };
        }),

      addChapter: (projectId, partial) => {
        let created!: ProjectChapter;
        set((s) => {
          const existing = s.chaptersByProject[projectId] ?? [];
          const nextIdx = existing.length;
          created = {
            id: `ch-${Date.now().toString(36)}-${nextIdx + 1}`,
            index: nextIdx,
            title: partial?.title?.trim() || `Бүлэг ${nextIdx + 1}`,
            summary: partial?.summary?.trim() || "",
            targetDuration: partial?.targetDuration ?? 60,
            status: partial?.status ?? "outline",
            continuityFromPrev: partial?.continuityFromPrev ?? nextIdx > 0,
            chapterVideoUrl: partial?.chapterVideoUrl,
            estimatedCostUsd: partial?.estimatedCostUsd,
          };
          const next = [...existing, created];
          return {
            chaptersByProject: { ...s.chaptersByProject, [projectId]: next },
            activeChapterByProject: {
              ...s.activeChapterByProject,
              [projectId]: s.activeChapterByProject[projectId] ?? created.id,
            },
          };
        });
        return created;
      },

      updateChapter: (projectId, chapterId, patch) =>
        set((s) => {
          const existing = s.chaptersByProject[projectId] ?? [];
          return {
            chaptersByProject: {
              ...s.chaptersByProject,
              [projectId]: existing.map((ch) =>
                ch.id === chapterId ? { ...ch, ...patch } : ch,
              ),
            },
          };
        }),

      removeChapter: (projectId, chapterId) =>
        set((s) => {
          const existing = s.chaptersByProject[projectId] ?? [];
          const filtered = reindex(existing.filter((ch) => ch.id !== chapterId));
          const active = s.activeChapterByProject[projectId];
          const nextActive =
            active === chapterId ? (filtered[0]?.id ?? null) : (active ?? filtered[0]?.id ?? null);
          return {
            chaptersByProject: { ...s.chaptersByProject, [projectId]: filtered },
            activeChapterByProject: { ...s.activeChapterByProject, [projectId]: nextActive },
          };
        }),

      reorderChapter: (projectId, chapterId, dir) =>
        set((s) => {
          const existing = s.chaptersByProject[projectId] ?? [];
          const idx = existing.findIndex((c) => c.id === chapterId);
          const target = idx + dir;
          if (idx < 0 || target < 0 || target >= existing.length) return s;
          const copy = [...existing];
          const [item] = copy.splice(idx, 1);
          copy.splice(target, 0, item!);
          return {
            chaptersByProject: { ...s.chaptersByProject, [projectId]: reindex(copy) },
          };
        }),

      setActiveChapter: (projectId, chapterId) =>
        set((s) => ({
          activeChapterByProject: { ...s.activeChapterByProject, [projectId]: chapterId },
        })),

      setWorldLock: (projectId, lock) =>
        set((s) => ({
          worldLockByProject: { ...s.worldLockByProject, [projectId]: lock },
        })),

      patchWorldLock: (projectId, patch) =>
        set((s) => {
          const cur = s.worldLockByProject[projectId] ?? DEFAULT_WORLD_LOCK;
          return {
            worldLockByProject: {
              ...s.worldLockByProject,
              [projectId]: { ...cur, ...patch },
            },
          };
        }),

      attachElementToWorld: (projectId, elementId) =>
        set((s) => {
          const cur = s.worldLockByProject[projectId] ?? DEFAULT_WORLD_LOCK;
          if (cur.elementIds.includes(elementId)) return s;
          return {
            worldLockByProject: {
              ...s.worldLockByProject,
              [projectId]: { ...cur, elementIds: [...cur.elementIds, elementId] },
            },
          };
        }),

      detachElementFromWorld: (projectId, elementId) =>
        set((s) => {
          const cur = s.worldLockByProject[projectId] ?? DEFAULT_WORLD_LOCK;
          return {
            worldLockByProject: {
              ...s.worldLockByProject,
              [projectId]: {
                ...cur,
                elementIds: cur.elementIds.filter((id) => id !== elementId),
              },
            },
          };
        }),

      setMasterSettings: (projectId, patch) =>
        set((s) => {
          const cur = s.masterSettingsByProject[projectId] ?? DEFAULT_MASTER_SETTINGS;
          return {
            masterSettingsByProject: {
              ...s.masterSettingsByProject,
              [projectId]: { ...cur, ...patch },
            },
          };
        }),

      clearProjectChapters: (projectId, opts) =>
        set((s) => {
          const nextChapters = { ...s.chaptersByProject };
          delete nextChapters[projectId];
          const nextActive = { ...s.activeChapterByProject };
          delete nextActive[projectId];
          if (opts?.preserveWorldLock) {
            return {
              chaptersByProject: nextChapters,
              activeChapterByProject: nextActive,
            };
          }
          const nextLock = { ...s.worldLockByProject };
          delete nextLock[projectId];
          const nextMaster = { ...s.masterSettingsByProject };
          delete nextMaster[projectId];
          return {
            chaptersByProject: nextChapters,
            activeChapterByProject: nextActive,
            worldLockByProject: nextLock,
            masterSettingsByProject: nextMaster,
          };
        }),
    }),
    {
      name: "urlaach-studio.chapters.v1",
      storage: browserStorage(),
    },
  ),
);
