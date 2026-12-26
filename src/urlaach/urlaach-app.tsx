"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { hasPlatformCredentials, submitGeneration } from "@/generation/actions";
import { getModel } from "@/generation/catalog";
import type { Surface } from "@/generation/catalog";
import { MissingCredentialsError } from "@/generation/credentials";
import { prepareDirectorProject } from "@/generation/director-project";
import { assemblePlane } from "@/generation/plane";
import type { GenerationStatus } from "@/generation/platform";
import { POLL_DEADLINE_MS, stopWatching, watchRequest } from "@/generation/poll";
import { useActive } from "@/generation/stores/active";
import {
  DEFAULT_MASTER_SETTINGS,
  DEFAULT_WORLD_LOCK,
  EMPTY_CHAPTERS,
  chapterRenderSignature,
  useChapters,
  type ProjectChapter,
} from "@/generation/stores/chapters";
import { compileCinemaPrompt, resolveScopedElements, useCinema } from "@/generation/stores/cinema";
import {
  formatMemoryForDirector,
  useAgentHandoff,
  type PersistedChatSession,
  type PersistedDirectorSession,
} from "@/generation/stores/handoff";
import {
  compileAgentMemoryContext,
  useAgentMemory,
  type AgentMemorySnapshot,
} from "@/generation/stores/memory";
import { useElements, type ElementKind } from "@/generation/stores/elements";
import { mergeProjectsLists, unionStringIds } from "@/generation/project-merge";
import {
  compileLockedStyleDirective,
  resolveEffectiveAspectRatio,
  useActiveProject,
  useProjects,
  type ContentFormat,
  type StudioProject,
} from "@/generation/stores/projects";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { useSettings } from "@/generation/stores/settings";
import {
  EMPTY_SHOTS,
  buildTimelineManifest,
  useStoryboard,
  type StoryboardShot,
} from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import type { UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { GRAIN_URI, artFor } from "./artwork";
import { CanvasView } from "./canvas-view";
import { ChatModeView } from "./chat-mode-view";
import { CinemaComposer } from "./cinema-composer";
import { CopilotDrawer } from "./copilot-drawer";
import { DirectorModeView } from "./director-mode-view";
import { ProjectsHubView } from "./projects-hub-view";
import { durationBadge, metaOf, ratioToCss } from "./data";
import { fileNameFor, saveFile } from "./download";
import { Gallery } from "./gallery";
import { HomeHub } from "./home-hub";
import {
  BrandKitView,
  CharactersHubView,
  MediaStudioView,
  VoiceStudioView,
} from "./tool-studios";
import {
  loadHistory,
  mergeHistory,
  replaceRequest,
  saveHistory,
  stepRun,
  type ActiveRun,
  type RunRecord,
  type RunShotLink,
} from "./history";
import { KeyModal } from "./key-modal";
import { Sidebar } from "./sidebar";
import { StudioTour } from "./studio-tour";
import { UpdateBanner } from "./update-banner";
import {
  ElementsView,
  ProjectBriefView,
  SettingsView,
  StoryboardView,
} from "./studio-views";
import { Viewer } from "./viewer";
import { WorkspaceTopbar } from "./workspace-topbar";

type RunDraft = {
  surface: Surface;
  modelId: string;
  modelLabel: string;
  prompt: string;
  ratio: string;
  meta: string;
  badge?: string;
  settings?: Record<string, unknown>;
  shotLink?: RunShotLink;
  createdAt: number;
};

function hueOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return h;
}

function rowId(requestId: string, offset: number, count: number): string {
  return count > 1 ? `${requestId}#${offset}` : requestId;
}

function runningRows(requestId: string, count: number, draft: RunDraft): RunRecord[] {
  return Array.from({ length: count }, (_, offset) => {
    const id = rowId(requestId, offset, count);
    return {
      id,
      requestId,
      surface: draft.surface,
      modelId: draft.modelId,
      modelLabel: draft.modelLabel,
      prompt: draft.prompt,
      ratio: draft.ratio,
      meta: draft.meta,
      badge: draft.badge,
      kind: draft.surface,
      urls: [],
      status: "running",
      art: artFor(draft.surface, hueOf(id), id),
      createdAt: draft.createdAt,
      settings: draft.settings,
      shotLink: draft.shotLink,
    };
  });
}

function terminalRows(
  requestId: string,
  draft: RunDraft,
  status: GenerationStatus,
): RunRecord[] {
  const urls =
    status.images?.map((img) => img.url) ?? (status.video ? [status.video.url] : []);
  const completed = status.status === "completed" && urls.length > 0;
  const base = status.requestId || requestId;
  const failure = completed
    ? undefined
    : typeof status.error === "string" && status.error
      ? status.error
      : "Generation failed";
  const delivered: Array<string | null> = completed ? urls : [null];
  return delivered.map((url, offset) => {
    const id = rowId(base, offset, delivered.length);
    return {
      id,
      requestId: base,
      surface: draft.surface,
      modelId: draft.modelId,
      modelLabel: draft.modelLabel,
      prompt: draft.prompt,
      ratio: draft.ratio,
      meta: draft.meta,
      badge: draft.badge,
      kind: draft.surface,
      urls: url ? [url] : [],
      status: completed ? "completed" : "failed",
      error: failure,
      art: artFor(draft.surface, hueOf(id), id),
      createdAt: draft.createdAt,
      settings: draft.settings,
      shotLink: draft.shotLink,
    };
  });
}

export function UrlaachApp({ fontClassName = "" }: { fontClassName?: string }) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const surface = useActive((s) => s.surface);
  const setModel = useActive((s) => s.setModel);
  const setSettings = useSettings((s) => s.set);

  const section = useWorkspace((s) => s.section);
  const activeFolderId = useWorkspace((s) => s.activeFolderId);
  const filter = useWorkspace((s) => s.filter);

  const project = useActiveProject();
  const folderByRunId = useProjects((s) => s.folderByRunId);
  const trashedIds = useProjects((s) => s.trashedIds);
  const assignRunToFolder = useProjects((s) => s.assignRunToFolder);
  const moveToTrash = useProjects((s) => s.moveToTrash);
  const restoreFromTrash = useProjects((s) => s.restoreFromTrash);
  const clearTrash = useProjects((s) => s.clearTrash);

  const elements = useElements((s) => s.elements);
  const upsertElementByHandle = useElements((s) => s.upsertElementByHandle);
  const shots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const updateShot = useStoryboard((s) => s.updateShot);
  const setShots = useStoryboard((s) => s.setShots);
  const setChapterShots = useStoryboard((s) => s.setChapterShots);

  const chaptersByProject = useChapters((s) => s.chaptersByProject);
  const activeChapterByProject = useChapters((s) => s.activeChapterByProject);
  const worldLockByProject = useChapters((s) => s.worldLockByProject);
  const masterSettingsByProject = useChapters((s) => s.masterSettingsByProject);
  const projectChapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const setChapters = useChapters((s) => s.setChapters);
  const updateChapter = useChapters((s) => s.updateChapter);
  const setWorldLock = useChapters((s) => s.setWorldLock);
  const setMasterSettings = useChapters((s) => s.setMasterSettings);
  const clearProjectChapters = useChapters((s) => s.clearProjectChapters);

  const setSection = useWorkspace((s) => s.setSection);
  const activeProjectId = useProjects((s) => s.activeProjectId);
  const projectsList = useProjects((s) => s.projects);
  const deletedProjectIds = useProjects((s) => s.deletedProjectIds);
  const shotsByProject = useStoryboard((s) => s.shotsByProject);
  const chatSessions = useAgentHandoff((s) => s.chatSessions);
  const activeChatId = useAgentHandoff((s) => s.activeChatId);
  const directorSessions = useAgentHandoff((s) => s.directorSessions);
  const activeDirectorSessionId = useAgentHandoff((s) => s.activeDirectorSessionId);
  const memoryUpdatedAt = useAgentMemory((s) => s.updatedAt);
  const memoryEnabled = useAgentMemory((s) => s.enabled);
  const [diskHydrated, setDiskHydrated] = useState(false);
  const diskSavedAtRef = useRef<string | undefined>(undefined);

  const [history, setHistory] = useState<RunRecord[]>([]);
  const [runs, setRuns] = useState<ActiveRun[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [freshIds, setFreshIds] = useState<string[]>([]);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [stitchingMaster, setStitchingMaster] = useState(false);
  const [expandingChapterId, setExpandingChapterId] = useState<string | null>(null);
  const [directing, setDirecting] = useState(false);
  const [scanPhase, setScanPhase] = useState<UploadScanPhase | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const handleScanStatus = useCallback((phase: UploadScanPhase) => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanPhase(phase);
    if (phase.state === "clean") {
      scanTimerRef.current = window.setTimeout(() => setScanPhase(null), 3200);
    }
  }, []);

  const latestMasterUrl = useMemo(() => {
    const found = history.find(
      (r) =>
        r.id.startsWith("master-") &&
        r.status === "completed" &&
        !trashedIds.includes(r.id) &&
        Boolean(r.urls[0]),
    );
    return found?.urls[0] ?? null;
  }, [history, trashedIds]);

  const galleryRef = useRef<HTMLDivElement>(null);
  const press = useRef(0);
  const alive = useRef(true);
  const generateBusyRef = useRef(false);

  useEffect(() => {
    let live = true;
    void loadHistory()
      .then((rows) => {
        if (!live) return;
        setHistory((cur) => mergeHistory(rows, cur));
        setHistoryLoaded(true);
      })
      .catch(() => {
        if (live) setHistoryLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (historyLoaded) void saveHistory(history);
  }, [historyLoaded, history]);

  useEffect(() => {
    void hasPlatformCredentials().then((ready) => {
      setKeyConfigured(ready);
    });
  }, []);

  // Hydrate full Studio State from `.urlaach-storage/studio-state.json` (schema v1 & v2)
  useEffect(() => {
    let live = true;
    void fetch("/api/studio-state")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!live || !data || data.exists === false) return;
        if (typeof data.savedAt === "string" && data.savedAt) {
          diskSavedAtRef.current = data.savedAt;
        }
        const localProjState = useProjects.getState();
        const mergedDeletedIds = unionStringIds(
          localProjState.deletedProjectIds,
          Array.isArray(data.deletedProjectIds) ? data.deletedProjectIds : undefined,
        );
        const projPatch: Partial<ReturnType<typeof useProjects.getState>> = {
          deletedProjectIds: mergedDeletedIds,
        };
        const mergedProjects = mergeProjectsLists<StudioProject>(
          localProjState.projects,
          Array.isArray(data.projects) ? data.projects : undefined,
          mergedDeletedIds,
        );
        if (mergedProjects.length > 0) {
          projPatch.projects = mergedProjects;
        }
        if (typeof data.activeProjectId === "string" && data.activeProjectId) {
          projPatch.activeProjectId = mergedProjects.some((p) => p.id === data.activeProjectId)
            ? data.activeProjectId
            : (mergedProjects[0]?.id ?? localProjState.activeProjectId);
        }
        if (data.folderByRunId && typeof data.folderByRunId === "object") {
          projPatch.folderByRunId = data.folderByRunId;
        }
        if (Array.isArray(data.trashedIds)) {
          projPatch.trashedIds = data.trashedIds;
        }
        if (Object.keys(projPatch).length > 0) {
          useProjects.setState(projPatch);
        }
        if (Array.isArray(data.elements) && data.elements.length > 0) {
          useElements.setState({ elements: data.elements });
        }
        if (data.shotsByProject && typeof data.shotsByProject === "object") {
          const localShots = useStoryboard.getState().shotsByProject;
          useStoryboard.setState({
            shotsByProject: { ...localShots, ...data.shotsByProject },
          });
        }
        const chPatch: Partial<ReturnType<typeof useChapters.getState>> = {};
        if (data.chaptersByProject && typeof data.chaptersByProject === "object") {
          chPatch.chaptersByProject = data.chaptersByProject;
        }
        if (data.activeChapterByProject && typeof data.activeChapterByProject === "object") {
          chPatch.activeChapterByProject = data.activeChapterByProject;
        }
        if (data.worldLockByProject && typeof data.worldLockByProject === "object") {
          chPatch.worldLockByProject = data.worldLockByProject;
        }
        if (data.masterSettingsByProject && typeof data.masterSettingsByProject === "object") {
          chPatch.masterSettingsByProject = data.masterSettingsByProject;
        }
        if (Object.keys(chPatch).length > 0) {
          useChapters.setState(chPatch);
        }
        if (Array.isArray(data.history) && data.history.length > 0) {
          setHistory((cur) => mergeHistory(data.history as RunRecord[], cur));
        }
        if (Array.isArray(data.chatSessions) && data.chatSessions.length > 0) {
          useAgentHandoff
            .getState()
            .hydrateChatSessions(
              data.chatSessions as PersistedChatSession[],
              typeof data.activeChatId === "string" ? data.activeChatId : undefined,
            );
        }
        if (Array.isArray(data.directorSessions) && data.directorSessions.length > 0) {
          useAgentHandoff
            .getState()
            .hydrateDirectorSessions(
              data.directorSessions as PersistedDirectorSession[],
              typeof data.activeDirectorSessionId === "string"
                ? data.activeDirectorSessionId
                : null,
            );
        }
        if (data.agentMemory && typeof data.agentMemory === "object") {
          useAgentMemory
            .getState()
            .hydrateFromDisk(data.agentMemory as Partial<AgentMemorySnapshot>);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (live) setDiskHydrated(true);
      });
    return () => {
      live = false;
    };
  }, []);

  // Auto-persist full Studio State (incl. gallery history, chat history & agent memory) to disk JSON (debounced + keepalive flush on pagehide)
  useEffect(() => {
    if (!diskHydrated || !historyLoaded) return;
    const flushState = (keepalive: boolean) => {
      const mem = useAgentMemory.getState();
      const agentMemorySnapshot: AgentMemorySnapshot = {
        enabled: mem.enabled,
        talkingStyle: mem.talkingStyle,
        visualPreferences: mem.visualPreferences,
        projectTendencies: mem.projectTendencies,
        preferredDurations: mem.preferredDurations,
        workHistory: mem.workHistory,
        customNotes: mem.customNotes,
        updatedAt: mem.updatedAt,
      };
      void fetch("/api/studio-state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive,
        body: JSON.stringify({
          baseSavedAt: diskSavedAtRef.current,
          activeProjectId,
          projects: projectsList,
          deletedProjectIds,
          elements,
          shotsByProject,
          history,
          folderByRunId,
          trashedIds,
          chaptersByProject,
          activeChapterByProject,
          worldLockByProject,
          masterSettingsByProject,
          chatSessions,
          activeChatId,
          directorSessions,
          activeDirectorSessionId,
          agentMemory: agentMemorySnapshot,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          if (res && typeof res.savedAt === "string" && res.savedAt) {
            diskSavedAtRef.current = res.savedAt;
          }
        })
        .catch(() => {});
    };
    const timer = setTimeout(() => flushState(false), 900);
    const onPageHide = () => {
      clearTimeout(timer);
      flushState(true);
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [
    diskHydrated,
    historyLoaded,
    activeProjectId,
    projectsList,
    deletedProjectIds,
    elements,
    shotsByProject,
    history,
    folderByRunId,
    trashedIds,
    chaptersByProject,
    activeChapterByProject,
    worldLockByProject,
    masterSettingsByProject,
    chatSessions,
    activeChatId,
    directorSessions,
    activeDirectorSessionId,
    memoryUpdatedAt,
    memoryEnabled,
  ]);

  // Single source of truth: invalidate cached chapter/master MP4s whenever any writer
  // (CanvasView, StoryboardView, Director, or background auto-bind) mutates a chapter's
  // render-affecting shot fields, order, or membership. Gated on diskHydrated so initial
  // state restoration never clears persisted video URLs.
  useEffect(() => {
    if (!diskHydrated) return;
    return useStoryboard.subscribe((nextState, prevState) => {
      if (nextState.shotsByProject === prevState.shotsByProject) return;
      const chStore = useChapters.getState();
      const projectIds = new Set([
        ...Object.keys(prevState.shotsByProject),
        ...Object.keys(nextState.shotsByProject),
      ]);
      for (const projId of projectIds) {
        const prevShots = prevState.shotsByProject[projId] ?? EMPTY_SHOTS;
        const nextShots = nextState.shotsByProject[projId] ?? EMPTY_SHOTS;
        if (prevShots === nextShots) continue;
        const chs = chStore.chaptersByProject[projId] ?? EMPTY_CHAPTERS;
        if (chs.length === 0) continue;

        let anyInvalidated = false;
        for (const ch of chs) {
          if (
            chapterRenderSignature(prevShots, ch.id) !==
            chapterRenderSignature(nextShots, ch.id)
          ) {
            if (ch.chapterVideoUrl) {
              chStore.updateChapter(projId, ch.id, { chapterVideoUrl: undefined });
            }
            anyInvalidated = true;
          }
        }
        if (anyInvalidated && chStore.masterSettingsByProject[projId]?.masterVideoUrl) {
          chStore.setMasterSettings(projId, { masterVideoUrl: undefined });
        }
      }
    });
  }, [diskHydrated]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      stopWatching();
    };
  }, []);

  const resume = useCallback(async (requestId: string, draft: RunDraft, expected: number) => {
    try {
      const status = await watchRequest(requestId, {
        deadline: draft.createdAt + POLL_DEADLINE_MS,
      });
      if (!alive.current) return;
      const records = terminalRows(requestId, draft, status);
      setHistory((prev) => {
        const next = replaceRequest(prev, requestId, records);
        void saveHistory(next);
        return next;
      });
      const okIds = records.filter((r) => r.status === "completed").map((r) => r.id);
      if (okIds.length) {
        setFreshIds((prev) => [...prev, ...okIds]);
        setTimeout(() => setFreshIds((prev) => prev.filter((id) => !okIds.includes(id))), 900);
      }
      // Auto-bind completed output back to its originating Storyboard shot (respects Stage 2 approval gate)
      const firstUrl = records.find((r) => r.status === "completed" && r.urls[0])?.urls[0];
      if (firstUrl && draft.shotLink) {
        const link = draft.shotLink;
        if (link.target === "video") {
          const existingShot = (useStoryboard.getState().shotsByProject[link.projectId] ?? []).find(
            (s) => s.id === link.shotId,
          );
          useStoryboard.getState().updateShot(link.projectId, link.shotId, { videoUrl: firstUrl });
          if (existingShot?.chapterId) {
            useChapters.getState().updateChapter(link.projectId, existingShot.chapterId, {
              chapterVideoUrl: undefined,
            });
            useChapters.getState().setMasterSettings(link.projectId, { masterVideoUrl: undefined });
          }
        } else {
          useStoryboard
            .getState()
            .updateShot(link.projectId, link.shotId, { keyframeUrl: firstUrl, keyframeApproved: false });
        }
        setNotice(`✓ ${link.shotTitle} ← ${draft.modelLabel}`);
        setTimeout(() => setNotice(null), 4000);
      }
      if (records.some((r) => r.status === "failed")) {
        setError(records[0]?.error ?? "OpenRouter generation failed");
      }
    } catch (caught) {
      if (!alive.current) return;
      const msg = caught instanceof Error ? caught.message : String(caught);
      setError(msg);
      setHistory((prev) => {
        const failed = runningRows(requestId, expected, draft).map((r) => ({
          ...r,
          status: "failed" as const,
          error: msg,
        }));
        const next = replaceRequest(prev, requestId, failed);
        void saveHistory(next);
        return next;
      });
    }
  }, []);

  const generateInner = useCallback(async () => {
    if (!keyConfigured) {
      setKeysOpen(true);
      return;
    }
    const basePlane = assemblePlane();
    if (!basePlane.prompt.text.trim()) return;

    const cinema = useCinema.getState();
    const chState = useChapters.getState();
    const curProjectId = useProjects.getState().activeProjectId;
    const curChapters = chState.chaptersByProject[curProjectId] ?? EMPTY_CHAPTERS;
    const curActiveChId = chState.activeChapterByProject[curProjectId] ?? curChapters[0]?.id ?? null;
    const curActiveCh = curChapters.find((c) => c.id === curActiveChId);
    const curWorldLock = chState.worldLockByProject[curProjectId] ?? DEFAULT_WORLD_LOCK;
    const scopedPool =
      curChapters.length > 0 && curWorldLock.elementIds.length > 0
        ? elements.filter((e) => curWorldLock.elementIds.includes(e.id))
        : elements;

    const { compiledPrompt, referencedImages } = compileCinemaPrompt(
      basePlane.prompt.text,
      {
        filmSetup: cinema.filmSetup,
        camera: cinema.camera,
        colorPalette: cinema.colorPalette,
        lighting: cinema.lighting,
      },
      scopedPool.length > 0 ? scopedPool : elements,
      curChapters.length > 0
        ? {
            activeChapterIndex: curActiveCh?.index,
            styleNote: curWorldLock.styleNote,
          }
        : undefined,
    );

    const entry = getModel(basePlane.model);
    const mergedMedia = { ...basePlane.media };
    if (referencedImages.length > 0) {
      if (entry.surface === "video" && !(mergedMedia.start?.length)) {
        mergedMedia.start = [
          { id: `el-start-${Date.now()}`, url: referencedImages[0]!, role: "start" },
        ];
      } else {
        const curRefs = mergedMedia.reference ?? [];
        const existingUrls = new Set(curRefs.map((i) => i.url));
        const extras = referencedImages
          .filter((u) => !existingUrls.has(u))
          .map((u, idx) => ({ id: `el-ref-${Date.now()}-${idx}`, url: u, role: "reference" as const }));
        mergedMedia.reference = [...curRefs, ...extras];
      }
    }

    const plane = {
      ...basePlane,
      prompt: { text: compiledPrompt },
      media: mergedMedia,
    };

    const ratio = ratioToCss(
      plane.settings.aspectRatio,
      entry.surface === "image" ? "9 / 16" : "9 / 16",
    );
    const meta = metaOf(entry, plane.settings);
    const badge = entry.surface === "video" ? durationBadge(plane.settings) : undefined;
    const batchCount = useActive.getState().batch;
    const startedAt = Date.now();
    const seq = ++press.current;

    const pending: ActiveRun[] = Array.from({ length: batchCount }, (_, i) => ({
      id: `pending-${seq}-${i}`,
      surface: entry.surface,
      modelLabel: entry.label,
      ratio,
      startedAt,
    }));

    const pendingShotLink = useWorkspace.getState().pendingShotLink ?? undefined;

    const draft: RunDraft = {
      surface: entry.surface,
      modelId: entry.id,
      modelLabel: entry.label,
      prompt: basePlane.prompt.text.trim(),
      ratio,
      meta,
      badge,
      settings: plane.settings,
      shotLink: pendingShotLink,
      createdAt: startedAt,
    };

    setError(null);
    setRuns((prev) => [...pending, ...prev]);

    let linkedSubmitted = false;
    await Promise.all(
      pending.map(async (slot) => {
        try {
          const queued = await submitGeneration(plane);
          if (!alive.current) return;
          if (pendingShotLink && !linkedSubmitted) {
            linkedSubmitted = true;
            useWorkspace.getState().clearPendingShotLink();
          }
          const rows = runningRows(queued.requestId, 1, draft);
          if (activeFolderId !== "all" && activeFolderId !== "trash") {
            assignRunToFolder(rows[0]!.id, activeFolderId);
          }
          setHistory((prev) => {
            const next = [...rows, ...prev];
            void saveHistory(next);
            return next;
          });
          setRuns((prev) => prev.filter((r) => r.id !== slot.id));
          void resume(queued.requestId, draft, 1);
        } catch (caught) {
          if (!alive.current) return;
          setRuns((prev) => prev.filter((r) => r.id !== slot.id));
          if (caught instanceof MissingCredentialsError) setKeysOpen(true);
          setError(caught instanceof Error ? caught.message : String(caught));
        }
      }),
    );
  }, [activeFolderId, assignRunToFolder, elements, keyConfigured, resume]);

  // Re-entry guard: a second click while submissions are in flight must never
  // spawn duplicate paid OpenRouter jobs (double-click / impatient retry).
  const generate = useCallback(async () => {
    if (generateBusyRef.current) return;
    generateBusyRef.current = true;
    try {
      await generateInner();
    } finally {
      generateBusyRef.current = false;
    }
  }, [generateInner]);

  const handleUploaded = useCallback(
    (url: string, file: File) => {
      const lower = file.name.toLowerCase();
      const isDoc =
        lower.endsWith(".pdf") ||
        lower.endsWith(".txt") ||
        lower.endsWith(".md") ||
        lower.endsWith(".csv") ||
        lower.endsWith(".json") ||
        lower.endsWith(".srt") ||
        lower.endsWith(".vtt") ||
        lower.endsWith(".docx");
      if (isDoc) {
        setNotice(`✓ ${file.name}`);
        setTimeout(() => setNotice(null), 4000);
        return;
      }
      const isVid = file.type.startsWith("video/");
      const id = `upload-${Date.now().toString(36)}`;
      const rec: RunRecord = {
        id,
        requestId: id,
        surface: isVid ? "video" : "image",
        modelId: isVid ? "veo-3.1-lite" : "seedream-5.5",
        modelLabel: t.topbar.upload,
        prompt: file.name,
        ratio: isVid ? "9 / 16" : "4 / 3",
        meta: `${(file.size / 1024 / 1024).toFixed(1)} MB`,
        kind: isVid ? "video" : "image",
        urls: [url],
        status: "completed",
        art: artFor(isVid ? "video" : "image", hueOf(id), id),
        createdAt: Date.now(),
      };
      if (activeFolderId !== "all" && activeFolderId !== "trash") {
        assignRunToFolder(id, activeFolderId);
      }
      setHistory((prev) => [rec, ...prev]);
    },
    [activeFolderId, assignRunToFolder, t.topbar.upload],
  );

  const exportManifest = useCallback(() => {
    const manifest = buildTimelineManifest(
      project.name,
      project.aspectRatio,
      shots,
      projectChapters.length > 0 ? projectChapters : undefined,
    );
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${project.name.toLowerCase().replace(/\s+/g, "-")}-timeline_manifest.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 5000);
    setNotice("timeline_manifest.json");
    setTimeout(() => setNotice(null), 3000);
  }, [project.aspectRatio, project.name, projectChapters, shots]);

  const stitchMaster = useCallback(async () => {
    const orderedUrls = projectChapters
      .map((c) => c.chapterVideoUrl)
      .filter((u): u is string => Boolean(u && u.startsWith("/api/media/")));
    if (orderedUrls.length === 0) {
      setError(t.chapters.needChapterVideo);
      return;
    }
    const ms = masterSettingsByProject[project.id] ?? DEFAULT_MASTER_SETTINGS;
    setStitchingMaster(true);
    setError(null);
    try {
      const res = await fetch("/api/assemble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "master_stitch",
          chapterVideoUrls: orderedUrls,
          transition: ms.transition,
          transitionDurationSec: ms.transitionDurationSec,
          bgmUrl: project.bgmAudioUrl,
          targetLufs: ms.targetLufs,
          aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, project.format),
          resolution: project.resolution ?? "1080p",
          dynamicRange: project.dynamicRange ?? "standard",
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Master stitch failed");
      setMasterSettings(project.id, { masterVideoUrl: data.url });
      const id = `master-${Date.now().toString(36)}`;
      const masterRec: RunRecord = {
        id,
        requestId: id,
        surface: "video",
        modelId: "veo-3.1-lite",
        modelLabel: "Urlaach Full Master (Clean)",
        prompt: `${project.name} — Full Chapter Master (${orderedUrls.length} ch)`,
        ratio: ratioToCss(resolveEffectiveAspectRatio(project.aspectRatio, project.format), "16 / 9"),
        meta: `${orderedUrls.length} Chapters · ${project.resolution ?? "1080p"} · AI Metadata Stripped`,
        kind: "video",
        urls: [data.url],
        status: "completed",
        art: artFor("video", hueOf(id), id),
        createdAt: Date.now(),
      };
      setHistory((prev) => [masterRec, ...prev]);
      setNotice(`✓ ${data.url}`);
      setTimeout(() => setNotice(null), 5000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setStitchingMaster(false);
    }
  }, [
    masterSettingsByProject,
    project.aspectRatio,
    project.bgmAudioUrl,
    project.dynamicRange,
    project.format,
    project.id,
    project.name,
    project.resolution,
    projectChapters,
    setMasterSettings,
    t.chapters.needChapterVideo,
  ]);

  const assembleFinal = useCallback(async () => {
    // Route chapter-mode projects through the two-stage chapter stitcher so chapter order,
    // transitions, and continuous BGM mastering are never bypassed.
    if (projectChapters.length > 0) {
      await stitchMaster();
      return;
    }

    const fromShots = shots
      .filter((s) => Boolean(s.videoUrl && s.videoUrl.startsWith("/api/media/")))
      .map((s) => ({
        videoUrl: s.videoUrl!,
        subtitle: s.subtitle,
        voiceAudioUrl: s.voiceAudioUrl,
        voiceActorId: s.voiceActorId,
        duration: s.duration,
      }));
    const fromHistory = history
      .filter(
        (r) =>
          !trashedIds.includes(r.id) &&
          r.surface === "video" &&
          r.status === "completed" &&
          r.urls[0]?.startsWith("/api/media/"),
      )
      .slice(0, 4)
      .map((r) => ({ videoUrl: r.urls[0]!, subtitle: "", voiceAudioUrl: undefined }));
    const payloadShots = fromShots.length > 0 ? fromShots : fromHistory;
    if (payloadShots.length === 0) {
      setError("Эхлээд дор хаяж нэг видео үүсгэсэн байх шаардлагатай.");
      return;
    }

    const targetLufs =
      project.format === "short_film" || project.format === "microdrama" ? -16.0 : -14.0;

    setPublishing(true);
    setError(null);
    try {
      const res = await fetch("/api/assemble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shots: payloadShots,
          voiceoverUrl: project.voiceoverAudioUrl,
          bgmUrl: project.bgmAudioUrl,
          targetLufs,
          targetDuration: project.targetDuration,
          aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, project.format),
          resolution: project.resolution ?? "1080p",
          dynamicRange: project.dynamicRange ?? "standard",
        }),
      });
      const data = (await res.json()) as {
        url?: string;
        error?: string;
        warnings?: string[];
      };
      if (!res.ok || !data.url) throw new Error(data.error || "Assembly failed");
      if (Array.isArray(data.warnings) && data.warnings.length > 0) {
        setNotice(
          locale === "mn"
            ? `⚠ Дууны анхааруулга ${data.warnings.length}: ${data.warnings[0]}`
            : `⚠ Audio warning (${data.warnings.length}): ${data.warnings[0]}`,
        );
      }
      const id = `master-${Date.now().toString(36)}`;
      const masterRec: RunRecord = {
        id,
        requestId: id,
        surface: "video",
        modelId: "veo-3.1-lite",
        modelLabel: "Urlaach Master (Clean)",
        prompt: `${project.name} — Final Clean Master`,
        ratio: ratioToCss(resolveEffectiveAspectRatio(project.aspectRatio, project.format), "9 / 16"),
        meta: `${project.resolution ?? "1080p"} · AI Metadata Stripped`,
        kind: "video",
        urls: [data.url],
        status: "completed",
        art: artFor("video", hueOf(id), id),
        createdAt: Date.now(),
      };
      setHistory((prev) => [masterRec, ...prev]);
      setNotice(`✓ ${data.url}`);
      setTimeout(() => setNotice(null), 5000);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setPublishing(false);
    }
  }, [
    history,
    project.aspectRatio,
    project.bgmAudioUrl,
    project.dynamicRange,
    project.format,
    project.name,
    project.resolution,
    project.targetDuration,
    project.voiceoverAudioUrl,
    projectChapters.length,
    shots,
    stitchMaster,
    trashedIds,
    locale,
  ]);

  const visible = useMemo(() => {
    const inTrash = activeFolderId === "trash";
    return history.filter((rec) => {
      const isTrashed = trashedIds.includes(rec.id);
      if (inTrash !== isTrashed) return false;
      if (!inTrash && activeFolderId !== "all" && folderByRunId[rec.id] !== activeFolderId) {
        return false;
      }
      if (filter === "image") return rec.surface === "image";
      if (filter === "video") return rec.surface === "video";
      if (filter === "favorites") return rec.favorite === true;
      return true;
    });
  }, [activeFolderId, filter, folderByRunId, history, trashedIds]);

  const pickedSet = useMemo(() => new Set(selected), [selected]);
  const busy = runs.length > 0 || history.some((r) => r.status === "running");

  // Guard against accidental tab/window close while renders, directing, or FFmpeg assembly are active.
  useEffect(() => {
    if (!busy && !publishing && !stitchingMaster && !directing) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [busy, publishing, stitchingMaster, directing]);

  const viewerItem = viewerId
    ? (history.find((r) => r.id === viewerId && r.status !== "running") ?? null)
    : null;
  const viewable = useMemo(() => visible.filter((r) => r.status !== "running"), [visible]);
  const prevRun = viewerId ? stepRun(viewable, viewerId, -1) : null;
  const nextRun = viewerId ? stepRun(viewable, viewerId, 1) : null;

  const reuseRun = useCallback(
    (rec: RunRecord) => {
      try {
        setModel(rec.modelId);
      } catch {
        // fallback if old model id
      }
      if (rec.surface === "image") useImagePrompt.getState().setText(rec.prompt);
      else useVideoPrompt.getState().setText(rec.prompt);
      if (rec.settings) {
        setSettings(rec.modelId, rec.settings);
      }
    },
    [setModel, setSettings],
  );

  const toggleFavorite = useCallback((rec: RunRecord) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === rec.id ? { ...item, favorite: !item.favorite } : item)),
    );
  }, []);

  const deleteRun = useCallback(
    (rec: RunRecord) => {
      if (activeFolderId === "trash") {
        setHistory((prev) => prev.filter((i) => i.id !== rec.id));
        restoreFromTrash([rec.id]);
      } else {
        moveToTrash([rec.id]);
      }
    },
    [activeFolderId, moveToTrash, restoreFromTrash],
  );

  const assembleChapter = useCallback(
    async (chapterId: string) => {
      const ch = projectChapters.find((c) => c.id === chapterId);
      if (!ch) return;
      const chShots = shots
        .filter((s) => s.chapterId === chapterId && Boolean(s.videoUrl && s.videoUrl.startsWith("/api/media/")))
        .map((s) => ({
          videoUrl: s.videoUrl!,
          subtitle: s.subtitle,
          voiceAudioUrl: s.voiceAudioUrl,
          voiceActorId: s.voiceActorId,
          duration: s.duration,
        }));
      if (chShots.length === 0) {
        setError("Энэ бүлэгт нэгтгэх бэлэн видео хараахан алга.");
        return;
      }
      const ms = masterSettingsByProject[project.id] ?? DEFAULT_MASTER_SETTINGS;
      setPublishing(true);
      setError(null);
      try {
        const res = await fetch("/api/assemble", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "chapter",
            chapterId,
            shots: chShots,
            // Stage A keeps chapter previews BGM-free so Stage B (stitchMaster) mixes
            // continuous ducked BGM once across the entire stitched master without doubling.
            targetLufs: ms.targetLufs,
            targetDuration: ch.targetDuration,
            aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, project.format),
            resolution: project.resolution ?? "1080p",
            dynamicRange: project.dynamicRange ?? "standard",
          }),
        });
        const data = (await res.json()) as {
          url?: string;
          error?: string;
          warnings?: string[];
        };
        if (!res.ok || !data.url) throw new Error(data.error || "Chapter assembly failed");
        if (Array.isArray(data.warnings) && data.warnings.length > 0) {
          setNotice(
            locale === "mn"
              ? `⚠ Дууны анхааруулга ${data.warnings.length}: ${data.warnings[0]}`
              : `⚠ Audio warning (${data.warnings.length}): ${data.warnings[0]}`,
          );
        }
        updateChapter(project.id, chapterId, {
          chapterVideoUrl: data.url,
          status: "assembled",
        });
        const id = `chapter-${chapterId}-${Date.now().toString(36)}`;
        const chRec: RunRecord = {
          id,
          requestId: id,
          surface: "video",
          modelId: "veo-3.1-lite",
          modelLabel: `${t.chapters.chapterPrefix} ${ch.index + 1}`,
          prompt: `${project.name} — ${ch.title}`,
          ratio: ratioToCss(project.aspectRatio, "16 / 9"),
          meta: "Chapter Preview · Clean MP4",
          kind: "video",
          urls: [data.url],
          status: "completed",
          art: artFor("video", hueOf(id), id),
          createdAt: Date.now(),
        };
        setHistory((prev) => [chRec, ...prev]);
        setNotice(`✓ ${ch.title} → ${data.url}`);
        setTimeout(() => setNotice(null), 5000);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      } finally {
        setPublishing(false);
      }
    },
    [
      masterSettingsByProject,
      project.aspectRatio,
      project.dynamicRange,
      project.format,
      project.id,
      project.name,
      project.resolution,
      projectChapters,
      shots,
      t.chapters.chapterPrefix,
      updateChapter,
      locale,
    ],
  );

  const expandChapterShots = useCallback(
    async (chapterId: string) => {
      const ch = projectChapters.find((c) => c.id === chapterId);
      if (!ch) return;
      setExpandingChapterId(chapterId);
      setError(null);
      try {
        const wl = worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK;
        const pool =
          wl.elementIds.length > 0
            ? elements.filter((e) => wl.elementIds.includes(e.id))
            : elements;
        const scoped = resolveScopedElements(pool, ch.index);
        const prevCh = ch.index > 0 ? projectChapters[ch.index - 1] : undefined;
        const prevShots = prevCh ? shots.filter((s) => s.chapterId === prevCh.id) : [];
        const prevLastPrompt = prevShots[prevShots.length - 1]?.prompt;

        const agentModelId = useWorkspace.getState().agentModelId;
        const conversationMemory = formatMemoryForDirector(
          useAgentHandoff.getState().directorMemory,
        );
        const res = await fetch("/api/director", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "chapter_shots",
            agentModelId,
            conversationMemory: conversationMemory || undefined,
            agentMemory: compileAgentMemoryContext() || undefined,
            projectName: project.name,
            format: project.format,
            aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, project.format),
            resolution: project.resolution ?? "1080p",
            dynamicRange: project.dynamicRange ?? "standard",
            clipDuration: project.clipDuration ?? 5,
            locale,
            concept: project.concept,
            script: project.voiceoverScript || project.concept,
            styleNote: compileLockedStyleDirective(project.lockedStyle, wl.styleNote),
            lockedStyle: project.lockedStyle,
            chapter: {
              index: ch.index,
              title: ch.title,
              summary: ch.summary,
              targetDuration: ch.targetDuration,
            },
            lockedElements: scoped.map((e) => ({
              kind: e.kind,
              name: e.name,
              handle: e.handle,
              description: e.description,
              voiceActorId: e.voiceActorId,
            })),
            previousChapterSummary: prevCh?.summary,
            previousLastShotPrompt: prevLastPrompt,
            continuityFromPrev: ch.continuityFromPrev,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          shots?: Array<{
            title?: string;
            duration?: number;
            prompt?: string;
            subtitle?: string;
            modelId?: string;
            voiceActorId?: string;
          }>;
          error?: string;
        } | null;

        if (!res.ok || !Array.isArray(data?.shots) || data.shots.length === 0) {
          throw new Error(data?.error || "Failed to expand chapter shots");
        }

        const defaultVoice =
          scoped.find((e) => e.kind === "narrator" && e.voiceActorId)?.voiceActorId ??
          scoped.find((e) => e.kind === "character" && e.voiceActorId)?.voiceActorId ??
          wl.defaultVoiceActorId;

        const built: StoryboardShot[] = data.shots.map((s, idx) => ({
          id: `shot-${ch.index + 1}-${Date.now().toString(36)}-${idx + 1}`,
          chapterId,
          title: s.title?.trim() || `${t.chapters.chapterPrefix} ${ch.index + 1} · ${idx + 1}`,
          duration: typeof s.duration === "number" && s.duration > 0 ? s.duration : 6,
          prompt: s.prompt?.trim() || ch.summary,
          subtitle: s.subtitle?.trim() || "",
          modelId: s.modelId?.trim() || "veo-3.1-lite",
          keyframeApproved: false,
          voiceActorId: s.voiceActorId || defaultVoice,
        }));

        setChapterShots(project.id, chapterId, built);
        updateChapter(project.id, chapterId, {
          status: "shots_ready",
          chapterVideoUrl: undefined,
        });
        setMasterSettings(project.id, { masterVideoUrl: undefined });
        setNotice(`✓ ${ch.title} (${built.length} shots)`);
        setTimeout(() => setNotice(null), 4000);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught));
      } finally {
        setExpandingChapterId(null);
      }
    },
    [
      elements,
      locale,
      project.aspectRatio,
      project.clipDuration,
      project.concept,
      project.dynamicRange,
      project.format,
      project.id,
      project.lockedStyle,
      project.name,
      project.resolution,
      project.voiceoverScript,
      projectChapters,
      setChapterShots,
      setMasterSettings,
      shots,
      t.chapters.chapterPrefix,
      updateChapter,
      worldLockByProject,
    ],
  );

  const startDirectorFromHome = useCallback(
    async (
      promptText: string,
      fmt?: ContentFormat,
      options?: {
        targetDuration?: number;
        uploadedScript?: string;
        conversationMemory?: string;
        stayInDirector?: boolean;
      },
    ) => {
      const clean = promptText.trim();
      if (!clean) return;
      const preparedProject = prepareDirectorProject({
        prompt: clean,
        format: fmt,
        targetDuration: options?.targetDuration,
        uploadedScript: options?.uploadedScript,
        stayInDirector: options?.stayInDirector,
        mn: locale === "mn",
      });
      if (!preparedProject) return;
      // Use the live submission project, never the render-time project closure.
      const project = preparedProject;
      const targetDur = project.targetDuration;
      const scriptText = options?.uploadedScript?.trim() || clean;
      const submissionElements = useElements
        .getState()
        .elements.filter((element) => !element.projectId || element.projectId === project.id);
      const conversationMemory =
        options?.conversationMemory ||
        formatMemoryForDirector(useAgentHandoff.getState().directorMemory) ||
        undefined;
      setDirecting(true);
      setError(null);

      try {
        // Long-video Chapter Mode automatically activates at >= 120s (2+ minutes)
        const agentModelId = useWorkspace.getState().agentModelId;
        const currentWorldLock =
          useChapters.getState().worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK;
        const activeStyleNote = compileLockedStyleDirective(
          project.lockedStyle,
          currentWorldLock.styleNote,
        );
        if (targetDur >= 120) {
          const res = await fetch("/api/director", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "outline",
              agentModelId,
              conversationMemory,
              agentMemory: compileAgentMemoryContext() || undefined,
              projectName: project.name,
              concept: clean,
              script: scriptText,
              format: fmt ?? project.format,
              aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, fmt ?? project.format),
              resolution: project.resolution ?? "1080p",
              dynamicRange: project.dynamicRange ?? "standard",
              clipDuration: project.clipDuration ?? 5,
              targetDuration: targetDur,
              styleNote: activeStyleNote || undefined,
              lockedStyle: project.lockedStyle,
              elements: submissionElements.map((e) => ({
                kind: e.kind,
                name: e.name,
                handle: e.handle,
                description: e.description,
                voiceActorId: e.voiceActorId,
              })),
              locale,
            }),
          });
          const data = (await res.json().catch(() => null)) as {
            chapters?: Array<{ title?: string; summary?: string; targetDuration?: number }>;
            suggestedElements?: Array<{
              kind?: ElementKind;
              name?: string;
              handle?: string;
              description?: string;
              voiceActorId?: string;
            }>;
            styleNote?: string;
            error?: string;
          } | null;

          if (!res.ok || !Array.isArray(data?.chapters) || data.chapters.length === 0) {
            throw new Error(data?.error || "Could not generate chapter outline");
          }

          const nowSeed = Date.now().toString(36);
          const builtChapters: ProjectChapter[] = data.chapters.map((ch, idx) => ({
            id: `ch-${nowSeed}-${idx + 1}`,
            index: idx,
            title: ch.title?.trim() || `${t.chapters.chapterPrefix} ${idx + 1}`,
            summary: ch.summary?.trim() || "",
            targetDuration:
              typeof ch.targetDuration === "number" && ch.targetDuration >= 30
                ? Math.round(ch.targetDuration)
                : 60,
            status: "outline",
            continuityFromPrev: idx > 0,
          }));

          const attachedIds: string[] = [];
          let defaultVoiceActorId: string | undefined;
          for (const se of data.suggestedElements ?? []) {
            if (!se.name?.trim()) continue;
            const savedEl = upsertElementByHandle({
              kind: se.kind ?? "character",
              name: se.name.trim(),
              handle: se.handle?.trim() || se.name.trim(),
              description: se.description?.trim() || "",
              voiceActorId: se.voiceActorId,
              projectId: project.id,
              projectName: project.name,
              locked: true,
            });
            attachedIds.push(savedEl.id);
            if (!defaultVoiceActorId && se.voiceActorId) {
              defaultVoiceActorId = se.voiceActorId;
            }
          }

          setChapters(project.id, builtChapters);
          setWorldLock(project.id, {
            locked: Boolean(project.lockedStyle) || currentWorldLock.locked,
            elementIds: attachedIds,
            // Never let the LLM overwrite a user-chosen visual style lock
            styleNote: project.lockedStyle
              ? compileLockedStyleDirective(project.lockedStyle)
              : data.styleNote?.trim() || currentWorldLock.styleNote || "",
            defaultVoiceActorId,
          });
          setShots(project.id, []);
          if (!options?.stayInDirector) setSection("canvas");
          return;
        }

        // Standard short-video flow (<= 90s): single lane of shots; preserve user's locked world style
        clearProjectChapters(project.id, { preserveWorldLock: true });
        const res = await fetch("/api/director", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "shots",
            agentModelId,
            conversationMemory,
            agentMemory: compileAgentMemoryContext() || undefined,
            projectName: project.name,
            concept: clean,
            script: scriptText,
            format: fmt ?? project.format,
            aspectRatio: resolveEffectiveAspectRatio(project.aspectRatio, fmt ?? project.format),
            resolution: project.resolution ?? "1080p",
            dynamicRange: project.dynamicRange ?? "standard",
            clipDuration: project.clipDuration ?? 5,
            targetDuration: targetDur,
            styleNote: activeStyleNote || undefined,
            lockedStyle: project.lockedStyle,
            elements: submissionElements.map((e) => ({
              kind: e.kind,
              name: e.name,
              handle: e.handle,
              description: e.description,
              voiceActorId: e.voiceActorId,
            })),
            locale,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          shots?: Array<{
            title?: string;
            duration?: number;
            prompt?: string;
            subtitle?: string;
            modelId?: string;
          }>;
          suggestedElements?: Array<{
            kind?: ElementKind;
            name?: string;
            handle?: string;
            description?: string;
            voiceActorId?: string;
          }>;
          trimmedShotCount?: number;
        } | null;

        // Persist recurring @Elements (cast, wardrobe, objects, setting) for short videos too
        // so keyframes and videos share one locked world instead of drifting scene-to-scene.
        if (res.ok && Array.isArray(data?.suggestedElements) && data.suggestedElements.length > 0) {
          const attachedIds = new Set<string>(currentWorldLock.elementIds);
          let defaultVoiceActorId = currentWorldLock.defaultVoiceActorId;
          for (const se of data.suggestedElements) {
            if (!se.name?.trim()) continue;
            const savedEl = upsertElementByHandle({
              kind: se.kind ?? "character",
              name: se.name.trim(),
              handle: se.handle?.trim() || se.name.trim(),
              description: se.description?.trim() || "",
              voiceActorId: se.voiceActorId,
              projectId: project.id,
              projectName: project.name,
              locked: true,
            });
            attachedIds.add(savedEl.id);
            if (!defaultVoiceActorId && se.voiceActorId) {
              defaultVoiceActorId = se.voiceActorId;
            }
          }
          setWorldLock(project.id, {
            ...currentWorldLock,
            locked: true,
            elementIds: Array.from(attachedIds),
            ...(activeStyleNote ? { styleNote: activeStyleNote } : {}),
            ...(defaultVoiceActorId ? { defaultVoiceActorId } : {}),
          });
        }

        const mapped: StoryboardShot[] =
          res.ok && Array.isArray(data?.shots) && data.shots.length > 0
            ? data.shots.map((s, idx) => ({
                id: `shot-${Date.now().toString(36)}-${idx + 1}`,
                title: s.title?.trim() || `Үзэгдэл ${idx + 1}`,
                duration:
                  typeof s.duration === "number" && s.duration > 0
                    ? s.duration
                    : (project.clipDuration ?? 5),
                prompt: s.prompt?.trim() || clean,
                subtitle: s.subtitle?.trim() || "",
                modelId: s.modelId?.trim() || "veo-3.1-lite",
                keyframeApproved: false,
              }))
            : [
                {
                  id: `shot-${Date.now().toString(36)}-1`,
                  title: "Үзэгдэл 1",
                  duration: project.clipDuration ?? 5,
                  prompt: clean,
                  subtitle: "",
                  modelId: "veo-3.1-lite",
                  keyframeApproved: false,
                },
              ];
        setShots(project.id, mapped);
        if (typeof data?.trimmedShotCount === "number" && data.trimmedShotCount > 0) {
          setNotice(
            locale === "en"
              ? `${data.trimmedShotCount} excess scene(s) trimmed to strictly fit your ${targetDur}s budget.`
              : `Таны сонгосон ${targetDur}с хугацаанд багтаахын тулд илүү ${data.trimmedShotCount} үзэгдлийг хаслаа.`,
          );
          setTimeout(() => setNotice(null), 6000);
        }
        if (!options?.stayInDirector) setSection("canvas");
      } catch (caught) {
        if (targetDur >= 120) {
          setError(caught instanceof Error ? caught.message : "Failed to plan chapters");
        } else {
          setShots(project.id, [
            {
              id: `shot-${Date.now().toString(36)}-1`,
              title: "Үзэгдэл 1",
              duration: project.clipDuration ?? 5,
              prompt: clean,
              subtitle: "",
              modelId: "veo-3.1-lite",
              keyframeApproved: false,
            },
          ]);
          if (!options?.stayInDirector) setSection("canvas");
        }
      } finally {
        setDirecting(false);
      }
    },
    [
      clearProjectChapters,
      locale,
      setChapters,
      setSection,
      setShots,
      setWorldLock,
      t.chapters.chapterPrefix,
      upsertElementByHandle,
    ],
  );

  const openDirectorFromHome = useCallback(
    async (
      promptText: string,
      fmt?: ContentFormat,
      options?: { targetDuration?: number; uploadedScript?: string },
    ) => {
      const clean = promptText.trim();
      if (!clean) return;
      useAgentHandoff.getState().queueDirectorLaunch({
        prompt: clean,
        format: fmt,
        targetDuration: options?.targetDuration,
        uploadedScript: options?.uploadedScript,
      });
      useWorkspace.getState().setAgentMode("director");
      setSection("director");
    },
    [setSection],
  );

  const startChatFromHome = useCallback(
    (
      promptText: string,
      options?: { attachmentName?: string; attachmentText?: string },
    ) => {
      const clean = promptText.trim();
      if (clean) {
        useAgentHandoff.getState().queueChatLaunch({
          prompt: clean,
          attachmentName: options?.attachmentName,
          attachmentText: options?.attachmentText,
        });
      }
      useWorkspace.getState().setAgentMode("chat");
      setSection("chat");
    },
    [setSection],
  );

  const generateFromHome = useCallback(
    (targetSurface: "image" | "video") => {
      setSection(targetSurface);
      void generate();
    },
    [generate, setSection],
  );

  const galleryElement =
    visible.length === 0 && runs.length === 0 ? (
      <div className="us-empty-center">
        <div className="us-empty-title">
          {activeFolderId === "trash" ? t.empty.trashTitle : t.empty.title}
        </div>
        <div className="us-empty-sub">
          {activeFolderId === "trash" ? t.empty.trashSubtitle : t.empty.subtitle}
        </div>
      </div>
    ) : (
      <Gallery
        view="assets"
        surface={surface}
        items={visible}
        runs={runs}
        freshIds={freshIds}
        picked={pickedSet}
        onOpen={(id) => setViewerId(id)}
        onPick={(id) =>
          setSelected((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
          )
        }
        onReuse={reuseRun}
        onFavorite={toggleFavorite}
        onDownload={async (rec) => {
          if (rec.urls[0]) await saveFile(rec.urls[0], fileNameFor(rec, 0));
        }}
        onDelete={deleteRun}
        onStarter={(text) => {
          if (surface === "image") useImagePrompt.getState().setText(text);
          else useVideoPrompt.getState().setText(text);
        }}
        galleryRef={galleryRef}
      />
    );

  return (
    <div className={`ohf ${fontClassName}`} style={{ "--ohf-grain": GRAIN_URI } as React.CSSProperties}>
      <div className="us-shell">
        <Sidebar
          keyConfigured={keyConfigured}
          busy={busy}
          trashCount={trashedIds.length}
          onOpenKeys={() => setKeysOpen(true)}
        />

        <div className="us-workspace">
          <WorkspaceTopbar
            onUploaded={handleUploaded}
            onScanStatus={handleScanStatus}
            onExportManifest={exportManifest}
            onPublish={() => void assembleFinal()}
            publishing={publishing || stitchingMaster}
          />

          <UpdateBanner />

          <div className="cm-body-split">
            <div className="cm-stage-col">
              <main
                className={
                  section === "canvas" ||
                  section === "home" ||
                  section === "video" ||
                  section === "image" ||
                  section === "audio" ||
                  section === "chat" ||
                  section === "director" ||
                  section === "projects"
                    ? "cm-main-canvas"
                    : "us-canvas"
                }
                ref={galleryRef}
              >
                {error && (
                  <div className="ohf-alert" role="alert" style={{ marginBottom: 12 }}>
                    <span className="ohf-alert-text">{error}</span>
                    <button
                      type="button"
                      className="us-icon-btn"
                      aria-label="Dismiss error"
                      onClick={() => setError(null)}
                    >
                      ×
                    </button>
                  </div>
                )}
                {notice && (
                  <div className="cm-notice-bar" role="status" aria-live="polite">
                    {notice}
                  </div>
                )}
                {scanPhase && (
                  <div
                    className="cm-scan-banner"
                    data-state={scanPhase.state}
                    role="status"
                    aria-live="polite"
                  >
                    <span>
                      {scanPhase.state === "scanning"
                        ? `${t.canvas.scanningFile} (${scanPhase.fileName})`
                        : scanPhase.state === "clean"
                          ? `✓ ${t.canvas.fileClean} · ${scanPhase.fileName}`
                          : `${t.canvas.fileBlocked}: ${scanPhase.reasonMn}`}
                    </span>
                    <button
                      type="button"
                      className="cm-icon-btn"
                      aria-label="Close notice"
                      onClick={() => setScanPhase(null)}
                    >
                      ×
                    </button>
                  </div>
                )}

                {section === "home" && (
                  <HomeHub
                    busy={busy}
                    directing={directing}
                    onStartDirector={openDirectorFromHome}
                    onStartChat={startChatFromHome}
                    onGenerateMedia={generateFromHome}
                    onScanStatus={handleScanStatus}
                  />
                )}
                {section === "video" && (
                  <MediaStudioView
                    surface="video"
                    busy={busy}
                    onGenerate={() => void generate()}
                    onScanStatus={handleScanStatus}
                    rightGallery={galleryElement}
                  />
                )}
                {section === "image" && (
                  <MediaStudioView
                    surface="image"
                    busy={busy}
                    onGenerate={() => void generate()}
                    onScanStatus={handleScanStatus}
                    rightGallery={galleryElement}
                  />
                )}
                {section === "audio" && <VoiceStudioView />}
                {section === "chat" && (
                  <ChatModeView
                    hasAssets={visible.length > 0 || runs.length > 0}
                    rightGallery={galleryElement}
                    onScanStatus={handleScanStatus}
                  />
                )}
                {section === "projects" && <ProjectsHubView />}
                {section === "characters" && <CharactersHubView />}
                {section === "brand" && <BrandKitView />}
                {section === "canvas" && (
                  <CanvasView
                    history={history}
                    latestMasterUrl={latestMasterUrl}
                    assembling={publishing}
                    expandingChapterId={expandingChapterId}
                    stitchingMaster={stitchingMaster}
                    onAssemble={() => void assembleFinal()}
                    onAssembleChapter={(chId) => void assembleChapter(chId)}
                    onExpandChapter={(chId) => void expandChapterShots(chId)}
                    onStitchMaster={() => void stitchMaster()}
                    onExportManifest={exportManifest}
                    onScanStatus={handleScanStatus}
                    onOpenGallery={() => useWorkspace.getState().setSection("assets")}
                  />
                )}
                {section === "brief" && <ProjectBriefView />}
                {section === "elements" && <ElementsView />}
                {section === "storyboard" && (
                  <StoryboardView
                    onAssemble={() => void assembleFinal()}
                    onExportManifest={exportManifest}
                    assembling={publishing || stitchingMaster}
                  />
                )}
                {section === "director" && (
                  <DirectorModeView
                    directing={directing}
                    latestMasterUrl={latestMasterUrl}
                    assembling={publishing || stitchingMaster}
                    expandingChapterId={expandingChapterId}
                    onStartDirector={startDirectorFromHome}
                    onExpandChapter={expandChapterShots}
                    onAssembleChapter={assembleChapter}
                    onAssembleFinal={assembleFinal}
                    onStitchMaster={stitchMaster}
                    onScanStatus={handleScanStatus}
                  />
                )}
                {section === "settings" && (
                  <SettingsView keyConfigured={keyConfigured} onOpenKeys={() => setKeysOpen(true)} />
                )}

                {section === "assets" && (
                  <>
                    {activeFolderId === "trash" && trashedIds.length > 0 && (
                      <div className="us-row" style={{ marginBottom: 14 }}>
                        <button
                          type="button"
                          className="us-btn-cyan"
                          onClick={() => restoreFromTrash(trashedIds)}
                        >
                          {t.empty.restore}
                        </button>
                        <button
                          type="button"
                          className="us-btn-ghost"
                          onClick={() => {
                            setHistory((prev) => prev.filter((r) => !trashedIds.includes(r.id)));
                            clearTrash();
                          }}
                        >
                          {t.empty.emptyTrash}
                        </button>
                      </div>
                    )}
                    {galleryElement}
                  </>
                )}
              </main>

              {section === "canvas" && (
                <CinemaComposer busy={busy} onGenerate={() => void generate()} />
              )}
            </div>

            {section === "canvas" && <CopilotDrawer />}
          </div>
        </div>

        {viewerItem && (
          <>
            <Viewer
              item={viewerItem}
              onPrev={prevRun ? () => setViewerId(prevRun.id) : undefined}
              onNext={nextRun ? () => setViewerId(nextRun.id) : undefined}
              onClose={() => setViewerId(null)}
              onReuse={() => reuseRun(viewerItem)}
              onFavorite={() => toggleFavorite(viewerItem)}
              onDelete={() => {
                setViewerId(null);
                deleteRun(viewerItem);
              }}
            />
            {shots.length > 0 && viewerItem.urls[0] && (
              <div
                style={{
                  position: "fixed",
                  bottom: 20,
                  left: "50%",
                  transform: "translateX(-50%)",
                  zIndex: 80,
                  display: "flex",
                  gap: 8,
                  padding: "8px 12px",
                  borderRadius: 12,
                  background: "rgba(16,17,18,0.94)",
                  border: "1px solid var(--cyan-32)",
                  boxShadow: "var(--shadow-3)",
                }}
              >
                <span style={{ fontSize: 12, color: "var(--tx2)", alignSelf: "center" }}>
                  Зохиолын самбарт холбох:
                </span>
                {shots.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    className="us-btn-cyan"
                    onClick={() => {
                      const url = viewerItem.urls[0]!;
                      if (viewerItem.surface === "video") {
                        updateShot(project.id, sh.id, { videoUrl: url });
                      } else {
                        updateShot(project.id, sh.id, { keyframeUrl: url });
                      }
                      setNotice(`✓ ${sh.title} ← ${viewerItem.modelLabel}`);
                      setTimeout(() => setNotice(null), 3000);
                    }}
                  >
                    {sh.title}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {keysOpen && (
          <KeyModal
            configured={keyConfigured}
            onClose={() => setKeysOpen(false)}
            onSaved={() => {
              setKeyConfigured(true);
              setKeysOpen(false);
              setError(null);
            }}
            onCleared={() => {
              void hasPlatformCredentials().then(setKeyConfigured);
            }}
          />
        )}
        <StudioTour />
      </div>
    </div>
  );
}
