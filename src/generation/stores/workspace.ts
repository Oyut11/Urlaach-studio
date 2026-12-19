"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { browserStorage } from "./browser-storage";

export type StudioSection =
  | "canvas"
  | "assets"
  | "brief"
  | "elements"
  | "storyboard"
  | "director"
  | "chat"
  | "settings";

export type CopilotTab = "brief" | "director" | "chat";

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
  copilotOpen: boolean;
  copilotTab: CopilotTab;
  advancedMode: boolean;
  /** Transient link so a render launched from Canvas/Storyboard auto-binds back to its shot. */
  pendingShotLink: PendingShotLink | null;
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
  toggleTools: () => void;
  setSection: (section: StudioSection) => void;
  setActiveFolder: (folderId: string) => void;
  setFilter: (filter: AssetFilter) => void;
  setViewMode: (mode: AssetViewMode) => void;
  setCopilotOpen: (open: boolean) => void;
  toggleCopilot: () => void;
  setCopilotTab: (tab: CopilotTab) => void;
  setAdvancedMode: (v: boolean) => void;
  setPendingShotLink: (link: PendingShotLink | null) => void;
  clearPendingShotLink: () => void;
};

function normalizeLegacySection(raw: unknown): {
  section: StudioSection;
  copilotOpen?: boolean;
  copilotTab?: CopilotTab;
} {
  if (raw === "brief" || raw === "director" || raw === "chat") {
    return { section: "canvas", copilotOpen: true, copilotTab: raw };
  }
  if (raw === "elements" || raw === "storyboard") {
    return { section: "canvas" };
  }
  if (raw === "assets" || raw === "settings" || raw === "canvas") {
    return { section: raw };
  }
  return { section: "canvas" };
}

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toolsExpanded: true,
      section: "canvas",
      activeFolderId: "all",
      filter: "all",
      viewMode: "masonry",
      copilotOpen: false,
      copilotTab: "brief",
      advancedMode: false,
      pendingShotLink: null,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleTools: () => set((s) => ({ toolsExpanded: !s.toolsExpanded })),
      setSection: (section) => {
        if (section === "brief" || section === "director" || section === "chat") {
          set({ section: "canvas", copilotOpen: true, copilotTab: section });
          return;
        }
        if (section === "elements" || section === "storyboard") {
          set({ section: "canvas" });
          return;
        }
        set({ section });
      },
      setActiveFolder: (activeFolderId) => set({ activeFolderId, section: "assets" }),
      setFilter: (filter) => set({ filter }),
      setViewMode: (viewMode) => set({ viewMode }),
      setCopilotOpen: (copilotOpen) => set({ copilotOpen }),
      toggleCopilot: () => set((s) => ({ copilotOpen: !s.copilotOpen })),
      setCopilotTab: (copilotTab) => set({ copilotTab, copilotOpen: true }),
      setAdvancedMode: (advancedMode) => set({ advancedMode }),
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
        copilotOpen: state.copilotOpen,
        copilotTab: state.copilotTab,
        advancedMode: state.advancedMode,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<WorkspaceState>;
        const mapped = normalizeLegacySection(p.section);
        return {
          ...current,
          ...p,
          section: mapped.section,
          copilotOpen: mapped.copilotOpen ?? p.copilotOpen ?? current.copilotOpen,
          copilotTab: mapped.copilotTab ?? p.copilotTab ?? current.copilotTab,
          advancedMode: typeof p.advancedMode === "boolean" ? p.advancedMode : current.advancedMode,
        };
      },
    },
  ),
);
