"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  aspectRatioToCss,
  compileLockedStyleDirective,
  resolveEffectiveAspectRatio,
  type ContentFormat,
  type LockedVisualStyle,
  type ProjectAspectRatio,
  type ProjectDynamicRange,
  type ProjectResolution,
} from "../creative-types";
import { browserStorage } from "./browser-storage";

export {
  aspectRatioToCss,
  compileLockedStyleDirective,
  resolveEffectiveAspectRatio,
  type ContentFormat,
  type LockedVisualStyle,
  type ProjectAspectRatio,
  type ProjectDynamicRange,
  type ProjectResolution,
};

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

type ProjectsState = {
  activeProjectId: string;
  projects: StudioProject[];
  deletedProjectIds: string[];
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
      deletedProjectIds: [],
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
          const nextDeleted = s.deletedProjectIds.includes(id)
            ? s.deletedProjectIds
            : [...s.deletedProjectIds, id];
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
            return {
              projects: [fresh],
              activeProjectId: fresh.id,
              deletedProjectIds: nextDeleted,
            };
          }
          const nextActive =
            s.activeProjectId === id ? remaining[0]!.id : s.activeProjectId;
          return {
            projects: remaining,
            activeProjectId: nextActive,
            deletedProjectIds: nextDeleted,
          };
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
