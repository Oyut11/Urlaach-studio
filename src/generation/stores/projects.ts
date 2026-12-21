"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type ContentFormat =
  | "explainer"
  | "short_film"
  | "commercial_ad"
  | "brand_ad"
  | "short_animation"
  | "microdrama"
  | "ugc"
  | "social_content";

export type ProjectResolution = "720p" | "1080p" | "4K";

export type ProjectDynamicRange = "standard" | "hdr" | "dolby_vision";

export type ProjectAspectRatio = "auto" | "21:9" | "16:9" | "4:3" | "1:1" | "3:4" | "9:16";

/**
 * Immutable user-chosen visual style lock (from the 60 curated styles or user-defined).
 * Neither the Lead Director Agent nor any subagent may alter, soften, or replace it.
 */
export type LockedVisualStyle = {
  /** Optional ID from the 60 curated visual styles (e.g. "anim-04"). */
  styleId?: string;
  /** Exact canonical style title in English. */
  titleEn: string;
  /** Optional Mongolian display title. */
  titleMn?: string;
  /** Exact visual rendering directive passed verbatim to all subagents. */
  directive: string;
  /** Optional visual references (e.g. "Studio Ghibli, Classic Disney"). */
  references?: string;
  /** Optional user-specified tone / direction notes. */
  toneDirection?: string;
  lockedByUser: true;
};

/** Compiles the authoritative, unmodified visual style string for agents and subagents. */
export function compileLockedStyleDirective(
  lockedStyle?: LockedVisualStyle | null,
  fallbackStyleNote?: string,
): string {
  if (lockedStyle) {
    const parts: string[] = [];
    if (lockedStyle.titleEn.trim()) {
      parts.push(`Visual Style: ${lockedStyle.titleEn.trim()}`);
    }
    if (lockedStyle.directive.trim()) {
      parts.push(lockedStyle.directive.trim());
    }
    if (lockedStyle.references?.trim()) {
      parts.push(`Aesthetic references: ${lockedStyle.references.trim()}`);
    }
    if (lockedStyle.toneDirection?.trim()) {
      parts.push(`Tone & Direction: ${lockedStyle.toneDirection.trim()}`);
    }
    return parts.join(". ");
  }
  return (fallbackStyleNote ?? "").trim();
}

export type StudioFolder = {
  id: string;
  name: string;
};

export type StudioProject = {
  id: string;
  name: string;
  format: ContentFormat;
  targetDuration: number;
  aspectRatio: string;
  resolution?: ProjectResolution;
  dynamicRange?: ProjectDynamicRange;
  clipDuration?: number;
  lockedStyle?: LockedVisualStyle;
  concept: string;
  voiceoverScript: string;
  voiceoverAudioUrl?: string;
  bgmAudioUrl?: string;
  folders: StudioFolder[];
  updatedAt: number;
};

const VERTICAL_FORMATS = new Set<ContentFormat>(["microdrama", "ugc", "social_content"]);

/** Resolves "auto" or missing aspect ratio deterministically from content format. */
export function resolveEffectiveAspectRatio(
  aspectRatio: string | undefined,
  format: ContentFormat,
): string {
  const clean = (aspectRatio ?? "").trim();
  if (!clean || clean === "auto") {
    return VERTICAL_FORMATS.has(format) ? "9:16" : "16:9";
  }
  return clean;
}

/** Converts an aspect ratio token ("16:9", "21:9", "auto", etc.) into a CSS aspect-ratio value. */
export function aspectRatioToCss(aspectRatio: string | undefined, format: ContentFormat): string {
  const eff = resolveEffectiveAspectRatio(aspectRatio, format);
  const parts = eff.split(":");
  if (parts.length === 2) {
    const w = Number(parts[0]);
    const h = Number(parts[1]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
      return `${w} / ${h}`;
    }
  }
  return "16 / 9";
}

type ProjectsState = {
  activeProjectId: string;
  projects: StudioProject[];
  folderByRunId: Record<string, string>;
  trashedIds: string[];
  setActiveProject: (id: string) => void;
  createProject: (name: string) => void;
  updateProject: (id: string, patch: Partial<Omit<StudioProject, "id" | "folders">>) => void;
  updateActiveProject: (patch: Partial<Omit<StudioProject, "id" | "folders">>) => void;
  deleteProject: (id: string) => void;
  addFolder: (name: string) => string;
  deleteFolder: (folderId: string) => void;
  assignRunToFolder: (runId: string, folderId: string) => void;
  moveToTrash: (ids: string[]) => void;
  restoreFromTrash: (ids: string[]) => void;
  clearTrash: () => void;
};

const DEFAULT_PROJECT: StudioProject = {
  id: "proj-default",
  name: "Шинэ төсөл",
  format: "commercial_ad",
  targetDuration: 8,
  aspectRatio: "9:16",
  resolution: "1080p",
  dynamicRange: "standard",
  clipDuration: 5,
  concept: "",
  voiceoverScript: "",
  folders: [{ id: "folder-getting-started", name: "Эхлэл" }],
  updatedAt: 1,
};

export const useProjects = create<ProjectsState>()(
  persist(
    (set, get) => ({
      activeProjectId: DEFAULT_PROJECT.id,
      projects: [DEFAULT_PROJECT],
      folderByRunId: {},
      trashedIds: [],
      setActiveProject: (activeProjectId) => set({ activeProjectId }),
      createProject: (name) => {
        const clean = name.trim();
        if (!clean) return;
        const proj: StudioProject = {
          id: `proj-${Date.now().toString(36)}`,
          name: clean,
          format: "social_content",
          targetDuration: 15,
          aspectRatio: "9:16",
          resolution: "1080p",
          dynamicRange: "standard",
          clipDuration: 5,
          concept: "",
          voiceoverScript: "",
          folders: [{ id: `folder-start-${Date.now().toString(36)}`, name: "Эхлэл" }],
          updatedAt: Date.now(),
        };
        set((s) => ({ projects: [proj, ...s.projects], activeProjectId: proj.id }));
      },
      updateProject: (id, patch) => {
        set((s) => ({
          projects: s.projects.map((p) => {
            if (p.id !== id) return p;
            const nextName =
              typeof patch.name === "string" ? patch.name.trim() || p.name : p.name;
            return { ...p, ...patch, name: nextName, updatedAt: Date.now() };
          }),
        }));
      },
      updateActiveProject: (patch) => {
        const activeId = get().activeProjectId;
        get().updateProject(activeId, patch);
      },
      deleteProject: (id) => {
        set((s) => {
          const remaining = s.projects.filter((p) => p.id !== id);
          if (remaining.length === 0) {
            const fresh: StudioProject = {
              id: `proj-${Date.now().toString(36)}`,
              name: "Шинэ төсөл",
              format: "commercial_ad",
              targetDuration: 60,
              aspectRatio: "16:9",
              resolution: "1080p",
              dynamicRange: "standard",
              clipDuration: 5,
              concept: "",
              voiceoverScript: "",
              folders: [{ id: `folder-start-${Date.now().toString(36)}`, name: "Эхлэл" }],
              updatedAt: Date.now(),
            };
            return { projects: [fresh], activeProjectId: fresh.id };
          }
          const nextActive =
            s.activeProjectId === id ? remaining[0]!.id : s.activeProjectId;
          return { projects: remaining, activeProjectId: nextActive };
        });
      },
      addFolder: (name) => {
        const clean = name.trim();
        const id = `folder-${Date.now().toString(36)}`;
        if (!clean) return id;
        const activeId = get().activeProjectId;
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === activeId ? { ...p, folders: [...p.folders, { id, name: clean }] } : p,
          ),
        }));
        return id;
      },
      deleteFolder: (folderId) => {
        const activeId = get().activeProjectId;
        set((s) => ({
          projects: s.projects.map((p) =>
            p.id === activeId
              ? { ...p, folders: p.folders.filter((f) => f.id !== folderId) }
              : p,
          ),
        }));
      },
      assignRunToFolder: (runId, folderId) =>
        set((s) => ({ folderByRunId: { ...s.folderByRunId, [runId]: folderId } })),
      moveToTrash: (ids) =>
        set((s) => ({ trashedIds: Array.from(new Set([...s.trashedIds, ...ids])) })),
      restoreFromTrash: (ids) =>
        set((s) => ({ trashedIds: s.trashedIds.filter((id) => !ids.includes(id)) })),
      clearTrash: () => set({ trashedIds: [] }),
    }),
    {
      name: "urlaach-studio.projects.v1",
      storage: browserStorage(),
    },
  ),
);

export function useActiveProject(): StudioProject {
  const projects = useProjects((s) => s.projects);
  const activeId = useProjects((s) => s.activeProjectId);
  return projects.find((p) => p.id === activeId) ?? projects[0] ?? DEFAULT_PROJECT;
}
