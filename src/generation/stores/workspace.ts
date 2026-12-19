"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type StudioSection =
  | "assets"
  | "brief"
  | "elements"
  | "storyboard"
  | "director"
  | "chat"
  | "settings";

export type AssetFilter = "all" | "image" | "video" | "favorites";
export type AssetViewMode = "masonry" | "grid";

export type PendingShotLink = {
  projectId: string;
  shotId: string;
  shotTitle: string;
  target: "keyframe" | "video";
};

type WorkspaceState = {
  sidebarCollapsed: boolean;
  toolsExpanded: boolean;
  section: StudioSection;
  activeFolderId: string; // "all" | "trash" | folder.id
  filter: AssetFilter;
  viewMode: AssetViewMode;
  /** Transient link so a render launched from Storyboard auto-binds back to its shot. */
  pendingShotLink: PendingShotLink | null;
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
  toggleTools: () => void;
  setSection: (section: StudioSection) => void;
  setActiveFolder: (folderId: string) => void;
  setFilter: (filter: AssetFilter) => void;
  setViewMode: (mode: AssetViewMode) => void;
  setPendingShotLink: (link: PendingShotLink | null) => void;
  clearPendingShotLink: () => void;
};

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toolsExpanded: true,
      section: "assets",
      activeFolderId: "all",
      filter: "all",
      viewMode: "masonry",
      pendingShotLink: null,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleTools: () => set((s) => ({ toolsExpanded: !s.toolsExpanded })),
      setSection: (section) => set({ section }),
      setActiveFolder: (activeFolderId) => set({ activeFolderId, section: "assets" }),
      setFilter: (filter) => set({ filter }),
      setViewMode: (viewMode) => set({ viewMode }),
      setPendingShotLink: (pendingShotLink) => set({ pendingShotLink }),
      clearPendingShotLink: () => set({ pendingShotLink: null }),
    }),
    {
      name: "urlaach-studio.workspace.v1",
      storage: browserStorage(),
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        toolsExpanded: state.toolsExpanded,
        section: state.section,
        activeFolderId: state.activeFolderId,
        filter: state.filter,
        viewMode: state.viewMode,
      }),
    },
  ),
);
