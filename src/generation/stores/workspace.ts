"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { DEFAULT_AGENT_MODEL_ID, isAllowedAgentModel } from "@/generation/catalog/agent-models";
import { browserStorage } from "./browser-storage";

export type StudioSection =
  | "home"
  | "projects"
  | "canvas"
  | "video"
  | "image"
  | "audio"
  | "chat"
  | "characters"
  | "brand"
  | "assets"
  | "brief"
  | "elements"
  | "storyboard"
  | "director"
  | "settings";

export type HomeTab = "agents" | "tools";
export type AgentMode = "director" | "chat";
export type RunMode = "ask" | "direct";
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
  homeTab: HomeTab;
  agentMode: AgentMode;
  runMode: RunMode;
  activeFolderId: string; // "all" | "trash" | folder.id
  filter: AssetFilter;
  viewMode: AssetViewMode;
  copilotOpen: boolean;
  copilotTab: CopilotTab;
  advancedMode: boolean;
  /** Selected OpenRouter Lead Agent model synced across Chat Mode and Director Mode. */
  agentModelId: string;
  /** Transient link so a render launched from Canvas/Storyboard auto-binds back to its shot. */
  pendingShotLink: PendingShotLink | null;
  /** Transient (never persisted): opens Director Studio Canvas only when user submits a brief or explicitly opens a saved project. */
  directorCanvasOpen: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  toggleSidebar: () => void;
  toggleTools: () => void;
  setSection: (section: StudioSection) => void;
  setDirectorCanvasOpen: (open: boolean) => void;
  openDirectorBrief: () => void;
  openDirectorCanvas: () => void;
  setHomeTab: (tab: HomeTab) => void;
  setAgentMode: (mode: AgentMode) => void;
  setRunMode: (mode: RunMode) => void;
  setActiveFolder: (folderId: string) => void;
  setFilter: (filter: AssetFilter) => void;
  setViewMode: (mode: AssetViewMode) => void;
  setCopilotOpen: (open: boolean) => void;
  toggleCopilot: () => void;
  setCopilotTab: (tab: CopilotTab) => void;
  setAdvancedMode: (v: boolean) => void;
  setAgentModelId: (id: string) => void;
  setPendingShotLink: (link: PendingShotLink | null) => void;
  clearPendingShotLink: () => void;
};

const VALID_SECTIONS = new Set<StudioSection>([
  "home",
  "projects",
  "canvas",
  "video",
  "image",
  "audio",
  "chat",
  "characters",
  "brand",
  "assets",
  "director",
  "settings",
]);

function normalizeLegacySection(raw: unknown): {
  section: StudioSection;
  copilotOpen?: boolean;
  copilotTab?: CopilotTab;
} {
  if (raw === "brief") {
    return { section: "canvas", copilotOpen: true, copilotTab: "brief" };
  }
  if (raw === "elements") {
    return { section: "characters" };
  }
  if (raw === "storyboard") {
    return { section: "canvas" };
  }
  if (typeof raw === "string" && VALID_SECTIONS.has(raw as StudioSection)) {
    return { section: raw as StudioSection };
  }
  return { section: "home" };
}

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set) => ({
      // Default to Kling's airy 68px icon rail; users can expand to OpenArt's 232px grouped rail anytime
      sidebarCollapsed: true,
      toolsExpanded: true,
      section: "home",
      homeTab: "agents",
      agentMode: "director",
      runMode: "ask",
      activeFolderId: "all",
      filter: "all",
      viewMode: "masonry",
      copilotOpen: false,
      copilotTab: "brief",
      advancedMode: false,
      agentModelId: DEFAULT_AGENT_MODEL_ID,
      pendingShotLink: null,
      directorCanvasOpen: false,
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      toggleTools: () => set((s) => ({ toolsExpanded: !s.toolsExpanded })),
      setSection: (section) => {
        if (section === "brief") {
          set({ section: "canvas", copilotOpen: true, copilotTab: "brief" });
          return;
        }
        if (section === "elements") {
          set({ section: "characters" });
          return;
        }
        if (section === "storyboard") {
          set({ section: "canvas" });
          return;
        }
        if (section === "director") {
          set({ section: "director", directorCanvasOpen: false });
          return;
        }
        set({ section });
      },
      setDirectorCanvasOpen: (directorCanvasOpen) => set({ directorCanvasOpen }),
      openDirectorBrief: () => set({ section: "director", directorCanvasOpen: false }),
      openDirectorCanvas: () => set({ section: "director", directorCanvasOpen: true }),
      setHomeTab: (homeTab) => set({ homeTab }),
      setAgentMode: (agentMode) => set({ agentMode }),
      setRunMode: (runMode) => set({ runMode }),
      setActiveFolder: (activeFolderId) => set({ activeFolderId, section: "assets" }),
      setFilter: (filter) => set({ filter }),
      setViewMode: (viewMode) => set({ viewMode }),
      setCopilotOpen: (copilotOpen) => set({ copilotOpen }),
      toggleCopilot: () => set((s) => ({ copilotOpen: !s.copilotOpen })),
      setCopilotTab: (copilotTab) => set({ copilotTab, copilotOpen: true }),
      setAdvancedMode: (advancedMode) => set({ advancedMode }),
      setAgentModelId: (agentModelId) =>
        set({ agentModelId: isAllowedAgentModel(agentModelId) ? agentModelId : DEFAULT_AGENT_MODEL_ID }),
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
        homeTab: state.homeTab,
        agentMode: state.agentMode,
        runMode: state.runMode,
        activeFolderId: state.activeFolderId,
        filter: state.filter,
        viewMode: state.viewMode,
        copilotOpen: state.copilotOpen,
        copilotTab: state.copilotTab,
        advancedMode: state.advancedMode,
        agentModelId: state.agentModelId,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<WorkspaceState>;
        const mapped = normalizeLegacySection(p.section);
        return {
          ...current,
          ...p,
          section: mapped.section,
          homeTab: p.homeTab === "tools" ? "tools" : "agents",
          agentMode: p.agentMode === "chat" ? "chat" : "director",
          runMode: p.runMode === "direct" ? "direct" : "ask",
          copilotOpen: mapped.copilotOpen ?? p.copilotOpen ?? current.copilotOpen,
          copilotTab: mapped.copilotTab ?? p.copilotTab ?? current.copilotTab,
          advancedMode: typeof p.advancedMode === "boolean" ? p.advancedMode : current.advancedMode,
          agentModelId: isAllowedAgentModel(p.agentModelId)
            ? p.agentModelId
            : DEFAULT_AGENT_MODEL_ID,
        };
      },
    },
  ),
);
