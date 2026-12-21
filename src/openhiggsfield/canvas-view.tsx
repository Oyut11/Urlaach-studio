"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

import { auditMongolianLine, checkSyllableFit } from "@/audio/mongolian-guard";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import {
  DEFAULT_MASTER_SETTINGS,
  DEFAULT_WORLD_LOCK,
  EMPTY_CHAPTERS,
  deriveChapterStatus,
  useChapters,
  type MasterTransition,
  type ProjectChapter,
} from "@/generation/stores/chapters";
import { resolveScopedElements } from "@/generation/stores/cinema";
import { useElements, type ElementKind, type StudioElement } from "@/generation/stores/elements";
import { useImageMedia, useVideoMedia } from "@/generation/stores/media";
import { compileAgentMemoryContext } from "@/generation/stores/memory";
import {
  compileLockedStyleDirective,
  useActiveProject,
  useProjects,
} from "@/generation/stores/projects";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { computeCanvasWires, getShotStage, type WirePath } from "./canvas/canvas-wires";
import { StarterTemplates, type StarterTemplate } from "./canvas/starter-templates";
import { useCanvasGestures } from "./canvas/use-canvas-gestures";
import { ChapterCrewBar } from "./chapter-crew-bar";
import { ChapterStrip } from "./chapter-strip";
import { buildShotRevisionPatch } from "./director/director-helpers";
import { saveFile } from "./download";
import type { RunRecord } from "./history";
import { WorldLockPanel } from "./world-lock-panel";

function SvgIcon({ d, size = 13 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const I = {
  plus: "M12 5v14M5 12h14",
  x: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  spark: "m12 3 1.8 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.9 2a2 2 0 0 0-1.3 1.3L12 21l-1.8-5.7a2 2 0 0 0-1.3-1.3L3 12l5.9-2a2 2 0 0 0 1.3-1.3z",
  film: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 4v16M17 4v16",
  lock: "M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  comment: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  image: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h.01M21 16l-5-5-11 9",
};

function Waveform({ active }: { active: boolean }) {
  const heights = [5, 10, 7, 14, 18, 9, 13, 19, 11, 6, 15, 12, 8, 16, 10, 6];
  return (
    <svg viewBox="0 0 96 22" width="76" height="18" aria-hidden="true" className="cm-wave">
      {heights.map((h, i) => (
        <rect
          key={i}
          x={i * 6}
          y={(22 - h) / 2}
          width="2.8"
          height={h}
          rx="1.4"
          fill={active ? "var(--accent-strong)" : "var(--tx4)"}
          fillOpacity={active ? 0.85 : 0.4}
        />
      ))}
    </svg>
  );
}

export function CanvasView({
  history,
  latestMasterUrl,
  assembling,
  expandingChapterId,
  stitchingMaster,
  onAssemble,
  onAssembleChapter,
  onExpandChapter,
  onStitchMaster,
  onExportManifest,
  onScanStatus,
  onOpenGallery,
}: {
  history: RunRecord[];
  latestMasterUrl: string | null;
  assembling: boolean;
  expandingChapterId: string | null;
  stitchingMaster: boolean;
  onAssemble: () => void;
  onAssembleChapter: (chapterId: string) => void;
  onExpandChapter: (chapterId: string) => void;
  onStitchMaster: () => void;
  onExportManifest: () => void;
  onScanStatus: (phase: UploadScanPhase) => void;
  onOpenGallery: () => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const project = useActiveProject();
  const updateActiveProject = useProjects((s) => s.updateActiveProject);

  const elements = useElements((s) => s.elements);
  const addElement = useElements((s) => s.addElement);
  const updateElement = useElements((s) => s.updateElement);

  const allShots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const addShot = useStoryboard((s) => s.addShot);
  const updateShot = useStoryboard((s) => s.updateShot);
  const removeShot = useStoryboard((s) => s.removeShot);
  const setShots = useStoryboard((s) => s.setShots);
  const setChapterShots = useStoryboard((s) => s.setChapterShots);

  const chapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const activeChapterId = useChapters((s) => s.activeChapterByProject[project.id] ?? null);
  const worldLock = useChapters((s) => s.worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK);
  const masterSettings = useChapters(
    (s) => s.masterSettingsByProject[project.id] ?? DEFAULT_MASTER_SETTINGS,
  );
  const setActiveChapter = useChapters((s) => s.setActiveChapter);
  const addChapter = useChapters((s) => s.addChapter);
  const updateChapter = useChapters((s) => s.updateChapter);
  const removeChapter = useChapters((s) => s.removeChapter);
  const reorderChapter = useChapters((s) => s.reorderChapter);
  const patchWorldLock = useChapters((s) => s.patchWorldLock);
  const attachElementToWorld = useChapters((s) => s.attachElementToWorld);
  const detachElementFromWorld = useChapters((s) => s.detachElementFromWorld);
  const setMasterSettings = useChapters((s) => s.setMasterSettings);

  const isChapterMode = chapters.length > 0;
  const activeChapter: ProjectChapter | null = useMemo(() => {
    if (!isChapterMode) return null;
    return chapters.find((c) => c.id === activeChapterId) ?? chapters[0] ?? null;
  }, [activeChapterId, chapters, isChapterMode]);

  const shots = useMemo(() => {
    if (!isChapterMode || !activeChapter) return allShots;
    return allShots.filter((s) => s.chapterId === activeChapter.id);
  }, [activeChapter, allShots, isChapterMode]);

  const worldElements = useMemo(() => {
    if (!isChapterMode) return elements;
    if (worldLock.elementIds.length > 0) {
      const idSet = new Set(worldLock.elementIds);
      return elements.filter((e) => idSet.has(e.id));
    }
    const scoped = elements.filter((e) => !e.projectId || e.projectId === project.id);
    return scoped.length > 0 ? scoped : elements;
  }, [elements, isChapterMode, project.id, worldLock.elementIds]);

  const visibleElements = useMemo(() => {
    if (!isChapterMode || !activeChapter) return elements;
    return resolveScopedElements(worldElements, activeChapter.index);
  }, [activeChapter, elements, isChapterMode, worldElements]);

  const [worldPanelOverride, setWorldPanelOverride] = useState<boolean | null>(null);
  const [masterPanelOpen, setMasterPanelOpen] = useState(false);
  const worldOpen =
    isChapterMode && !masterPanelOpen && (worldPanelOverride !== null ? worldPanelOverride : !worldLock.locked);

  const advancedMode = useWorkspace((s) => s.advancedMode);
  const agentModelId = useWorkspace((s) => s.agentModelId);
  const setPendingShotLink = useWorkspace((s) => s.setPendingShotLink);
  const setCopilotTab = useWorkspace((s) => s.setCopilotTab);

  const surface = useActive((s) => s.surface);
  const setModel = useActive((s) => s.setModel);
  const setImagePrompt = useImagePrompt((s) => s.setText);
  const imgPrompt = useImagePrompt((s) => s.text);
  const setVideoPrompt = useVideoPrompt((s) => s.setText);
  const vidPrompt = useVideoPrompt((s) => s.text);
  const addImageMedia = useImageMedia((s) => s.add);
  const addVideoMedia = useVideoMedia((s) => s.add);

  const {
    canvasView,
    projectNodePos,
    spaceDown,
    draggingNodeId,
    onViewportPointerDown,
    onViewportPointerMove,
    onViewportPointerUp,
    startNodeDrag,
    moveNodeDrag,
    endNodeDrag,
  } = useCanvasGestures(project.id);

  const [selectedHandle, setSelectedHandle] = useState<string | null>(null);
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [addingElement, setAddingElement] = useState(false);
  const [elKind, setElKind] = useState<ElementKind>("character");
  const [elName, setElName] = useState("");
  const [elHandle, setElHandle] = useState("");
  const [elDesc, setElDesc] = useState("");
  const [elImg, setElImg] = useState<string | undefined>(undefined);

  const [deletedShot, setDeletedShot] = useState<{ shot: StoryboardShot; index: number } | null>(null);
  const [unboundOpen, setUnboundOpen] = useState(false);

  const [ttsShotId, setTtsShotId] = useState<string | null>(null);
  const [ttsStatus, setTtsStatus] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [commentShotId, setCommentShotId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [revisingShotId, setRevisingShotId] = useState<string | null>(null);
  const [reviseStatus, setReviseStatus] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [recordingShotId, setRecordingShotId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stageRef = useRef<HTMLDivElement>(null);
  const [wirePaths, setWirePaths] = useState<WirePath[]>([]);

  const recomputeWires = useCallback(() => {
    setWirePaths(
      computeCanvasWires({
        stage: stageRef.current,
        zoom: canvasView.zoom,
        elements: visibleElements,
        shots,
        selectedHandle,
      }),
    );
  }, [canvasView.zoom, visibleElements, selectedHandle, shots]);

  useLayoutEffect(() => {
    recomputeWires();
    const raf = window.requestAnimationFrame(recomputeWires);
    const timer = window.setTimeout(recomputeWires, 220);
    window.addEventListener("resize", recomputeWires);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("resize", recomputeWires);
    };
  }, [recomputeWires, advancedMode, projectNodePos]);

  function applyStarterTemplate(tpl: StarterTemplate) {
    updateActiveProject({ format: tpl.format, aspectRatio: tpl.aspectRatio });
    const built: StoryboardShot[] = tpl.shots.map((s, idx) => ({
      id: `shot-${Date.now().toString(36)}-${idx + 1}`,
      title: s.title,
      duration: s.duration,
      prompt: s.prompt,
      subtitle: s.subtitle,
      modelId: "veo-3.1-lite",
      keyframeApproved: false,
      voiceActorId: VOICE_CAST[0]?.id,
      actingStateId: ACTING_STATES[0]?.id,
    }));
    setShots(project.id, built);
  }

  /**
   * Inserts `@handle` directly into the currently selected Shot's prompt if one is selected;
   * otherwise falls back to the floating bottom Cinema Composer prompt.
   */
  function insertHandle(handle: string) {
    setSelectedHandle(handle);
    const token = `@${handle}`;
    const targetShot = selectedShotId ? shots.find((s) => s.id === selectedShotId) : undefined;
    if (targetShot) {
      if (!targetShot.prompt.includes(token)) {
        updateShot(project.id, targetShot.id, {
          prompt: `${targetShot.prompt.trim()} ${token}`.trim(),
        });
      }
      return;
    }
    if (surface === "image") {
      if (!imgPrompt.includes(token)) setImagePrompt(`${imgPrompt.trim()} ${token}`.trim());
    } else {
      if (!vidPrompt.includes(token)) setVideoPrompt(`${vidPrompt.trim()} ${token}`.trim());
    }
  }

  function handleSaveElement(e: React.FormEvent) {
    e.preventDefault();
    if (!elName.trim()) return;
    const created = addElement({
      kind: elKind,
      name: elName.trim(),
      handle: elHandle.trim() || elName.trim(),
      description: elDesc.trim(),
      imageUrl: elImg,
      ...(isChapterMode && activeChapter
        ? {
            projectId: project.id,
            locked: worldLock.locked,
            ...(activeChapter.index > 0 ? { startChapterIndex: activeChapter.index } : {}),
          }
        : {}),
    });
    if (isChapterMode) {
      attachElementToWorld(project.id, created.id);
    }
    setElName("");
    setElHandle("");
    setElDesc("");
    setElImg(undefined);
    setAddingElement(false);
  }

  const prevChapterLastKeyframe = useMemo(() => {
    if (!isChapterMode || !activeChapter || activeChapter.index === 0 || !activeChapter.continuityFromPrev) {
      return null;
    }
    const prevChapter = chapters[activeChapter.index - 1];
    if (!prevChapter) return null;
    const prevShots = allShots.filter((s) => s.chapterId === prevChapter.id);
    for (let i = prevShots.length - 1; i >= 0; i--) {
      if (prevShots[i]?.keyframeUrl) return prevShots[i]!.keyframeUrl!;
    }
    return null;
  }, [activeChapter, allShots, chapters, isChapterMode]);

  async function uploadSafe(file: File): Promise<string | null> {
    try {
      const { url } = await uploadMedia(file, { onScanStatus });
      return url;
    } catch {
      return null;
    }
  }

  function launchKeyframeForShot(shot: StoryboardShot, shotIdx?: number) {
    setSelectedShotId(shot.id);
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "keyframe",
    });
    try {
      setModel("seedream-5.5");
    } catch {
      // keep current image model
    }
    setImagePrompt(shot.prompt);
    if (shotIdx === 0 && prevChapterLastKeyframe) {
      addImageMedia({
        id: `prev-ch-anchor-${shot.id}`,
        url: prevChapterLastKeyframe,
        role: "reference",
      });
    }
    document.querySelector<HTMLTextAreaElement>(".us-prompt-input")?.focus();
  }

  function launchVideoForShot(shot: StoryboardShot) {
    if (!shot.keyframeApproved) return;
    setSelectedShotId(shot.id);
    setPendingShotLink({
      projectId: project.id,
      shotId: shot.id,
      shotTitle: shot.title,
      target: "video",
    });
    try {
      setModel(shot.modelId || "veo-3.1-lite");
    } catch {
      // keep current video model
    }
    setVideoPrompt(shot.prompt);
    if (shot.keyframeUrl) {
      addVideoMedia({ id: `kf-${shot.id}`, url: shot.keyframeUrl, role: "start" });
    }
    document.querySelector<HTMLTextAreaElement>(".us-prompt-input")?.focus();
  }

  /**
   * Sends a per-shot revision comment to the Director agent (`revise_shot`), then
   * applies the returned patch via `buildShotRevisionPatch` so stale keyframes,
   * clips, and voice audio are cleared exactly like the Director Studio flow.
   */
  async function submitShotComment(shot: StoryboardShot) {
    const clean = commentText.trim();
    if (!clean || revisingShotId) return;
    const mn = locale === "mn";
    setRevisingShotId(shot.id);
    setReviseStatus((prev) => ({
      ...prev,
      [shot.id]: { ok: true, text: mn ? "Найруулагчид илгээж байна…" : "Sending to director…" },
    }));

    try {
      const res = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "revise_shot",
          agentModelId,
          agentMemory: compileAgentMemoryContext() || undefined,
          projectName: project.name,
          styleNote: compileLockedStyleDirective(project.lockedStyle, worldLock.styleNote),
          lockedStyle: project.lockedStyle,
          elements: worldElements.map((e) => ({
            kind: e.kind,
            name: e.name,
            handle: e.handle,
            description: e.description,
          })),
          shot: {
            id: shot.id,
            title: shot.title,
            duration: shot.duration,
            prompt: shot.prompt,
            subtitle: shot.subtitle,
            modelId: shot.modelId,
          },
          comment: clean,
          locale,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        title?: string;
        duration?: number;
        prompt?: string;
        subtitle?: string;
        regenerateTarget?: "keyframe" | "video" | "voice";
        agentReplyMn?: string;
        agentReplyEn?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.prompt) {
        throw new Error(
          data?.error || (mn ? "Үзэгдэл засварлахад алдаа гарлаа." : "Failed to revise shot."),
        );
      }

      const patch = buildShotRevisionPatch(shot, {
        title: data.title,
        duration: data.duration,
        prompt: data.prompt,
        subtitle: data.subtitle,
        regenerateTarget: data.regenerateTarget,
      });
      updateShot(project.id, shot.id, patch);

      setCommentShotId(null);
      setCommentText("");
      setReviseStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: true,
          text: mn
            ? data.agentReplyMn || "Энэ үзэгдлийн найруулгыг шинэчиллээ."
            : data.agentReplyEn || "Shot direction updated.",
        },
      }));
    } catch (err) {
      setReviseStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: false,
          text:
            err instanceof Error
              ? err.message
              : mn
                ? "Засвар илгээхэд алдаа гарлаа."
                : "Revision failed.",
        },
      }));
    } finally {
      setRevisingShotId(null);
    }
  }

  function generateRefImageForElement(el: StudioElement) {
    setPendingShotLink(null);
    try {
      setModel("seedream-5.5");
    } catch {
      // keep current image model
    }
    const base = [el.name, el.description, worldLock.styleNote].filter(Boolean).join(". ");
    setImagePrompt(`${base}. Clean reference sheet, zero text, zero watermarks.`);
    document.querySelector<HTMLTextAreaElement>(".us-prompt-input")?.focus();
  }

  function handleLockAndStart() {
    for (const el of worldElements) {
      updateElement(el.id, { locked: true });
    }
    const firstChapter = chapters[0];
    patchWorldLock(project.id, {
      locked: true,
      lockedAt: Date.now(),
      elementIds: worldElements.map((e) => e.id),
    });
    setWorldPanelOverride(false);
    setMasterPanelOpen(false);
    if (firstChapter) {
      setActiveChapter(project.id, firstChapter.id);
    }
  }

  function moveShot(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= shots.length) return;
    const copy = [...shots];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item!);
    if (isChapterMode && activeChapter) {
      setChapterShots(project.id, activeChapter.id, copy);
    } else {
      setShots(project.id, copy);
    }
  }

  function softDeleteShot(shot: StoryboardShot, idx: number) {
    if (selectedShotId === shot.id) setSelectedShotId(null);
    setDeletedShot({ shot, index: idx });
    removeShot(project.id, shot.id);
  }

  function undoDeleteShot() {
    if (!deletedShot) return;
    const copy = [...shots];
    copy.splice(Math.min(deletedShot.index, copy.length), 0, deletedShot.shot);
    if (isChapterMode && activeChapter) {
      setChapterShots(project.id, activeChapter.id, copy);
    } else {
      setShots(project.id, copy);
    }
    setDeletedShot(null);
  }

  async function generateVoiceForShot(shot: StoryboardShot) {
    const line = shot.subtitle.trim();
    if (!line) {
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: { ok: false, text: t.storyboard.voiceNeedSubtitle },
      }));
      return;
    }
    setTtsShotId(shot.id);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: line,
          voiceActorId: shot.voiceActorId ?? VOICE_CAST[0]!.id,
          actingStateId: shot.actingStateId ?? ACTING_STATES[0]!.id,
        }),
      });
      const data = (await res.json()) as {
        url?: string;
        cached?: boolean;
        voice?: string;
        durationSec?: number | null;
        error?: string;
      };
      if (!res.ok || !data.url) throw new Error(data.error || "TTS failed");
      updateShot(project.id, shot.id, { voiceAudioUrl: data.url });
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: true,
          text: data.cached ? t.storyboard.voiceCached : `${data.voice ?? "AI"} · ${data.durationSec ?? ""}s`,
        },
      }));
    } catch (caught) {
      setTtsStatus((prev) => ({
        ...prev,
        [shot.id]: {
          ok: false,
          text: caught instanceof Error ? caught.message : "TTS failed",
        },
      }));
    } finally {
      setTtsShotId(null);
    }
  }

  async function toggleMic(shotId: string) {
    if (recordingShotId === shotId && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingShotId(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const ext = blob.type.includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], `voice-${shotId}.${ext}`, { type: blob.type });
        const url = await uploadSafe(file);
        if (url) updateShot(project.id, shotId, { voiceAudioUrl: url });
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingShotId(shotId);
    } catch {
      setRecordingShotId(null);
    }
  }

  const totalSec = useMemo(() => shots.reduce((s, sh) => s + sh.duration, 0), [shots]);
  const readyVideos = useMemo(() => shots.filter((s) => Boolean(s.videoUrl)).length, [shots]);
  const readyVoices = useMemo(() => shots.filter((s) => Boolean(s.voiceAudioUrl)).length, [shots]);
  const targetLufs = isChapterMode
    ? masterSettings.targetLufs
    : project.format === "short_film" || project.format === "microdrama"
      ? -16
      : -14;

  const chapterEstUsd = useMemo(() => {
    if (!isChapterMode || !activeChapter) return null;
    if (shots.length > 0) {
      return shots.reduce(
        (sum, sh) => sum + (estimateGenerationCostUsd(sh.modelId, { duration: sh.duration }, 1) ?? 0.3),
        0,
      );
    }
    return (activeChapter.targetDuration / 5) * 0.3;
  }, [activeChapter, isChapterMode, shots]);

  const projectEstUsd = useMemo(() => {
    if (!isChapterMode) return null;
    return chapters.reduce((sum, ch) => {
      const chShots = allShots.filter((s) => s.chapterId === ch.id);
      if (chShots.length > 0) {
        return (
          sum +
          chShots.reduce(
            (s, sh) => s + (estimateGenerationCostUsd(sh.modelId, { duration: sh.duration }, 1) ?? 0.3),
            0,
          )
        );
      }
      return sum + (ch.targetDuration / 5) * 0.3;
    }, 0);
  }, [allShots, chapters, isChapterMode]);

  const activeMasterPreviewUrl = isChapterMode
    ? (activeChapter?.chapterVideoUrl ?? null)
    : latestMasterUrl;

  const assembledChaptersCount = useMemo(
    () => chapters.filter((c) => Boolean(c.chapterVideoUrl)).length,
    [chapters],
  );

  const unboundItems = useMemo(() => {
    const used = new Set<string>();
    for (const s of allShots) {
      if (s.keyframeUrl) used.add(s.keyframeUrl);
      if (s.videoUrl) used.add(s.videoUrl);
    }
    return history
      .filter((r) => r.status === "completed" && r.urls[0] && !used.has(r.urls[0]))
      .slice(0, 6);
  }, [allShots, history]);

  const defaultChapterVoiceId = useMemo(() => {
    const narrator = visibleElements.find((e) => e.kind === "narrator" && e.voiceActorId);
    if (narrator?.voiceActorId) return narrator.voiceActorId;
    const char = visibleElements.find((e) => e.kind === "character" && e.voiceActorId);
    return char?.voiceActorId ?? worldLock.defaultVoiceActorId ?? VOICE_CAST[0]?.id;
  }, [visibleElements, worldLock.defaultVoiceActorId]);

  const stageLabelMap = {
    planned: t.canvas.stagePlanned,
    review: t.canvas.stageReview,
    video: t.canvas.stageVideo,
    done: t.canvas.stageDone,
  } as const;

  const prevChapterLastFrameUrl = useMemo(() => {
    if (!activeChapter || activeChapter.index <= 0) return undefined;
    const prevChapter = chapters[activeChapter.index - 1];
    if (!prevChapter) return undefined;
    const prevShots = allShots.filter((s) => s.chapterId === prevChapter.id && Boolean(s.keyframeUrl));
    return prevShots[prevShots.length - 1]?.keyframeUrl;
  }, [activeChapter, chapters, allShots]);

  const anyVid = readyVideos > 0;
  const masterDone = Boolean(activeMasterPreviewUrl);

  return (
    <div className="cm-canvas-shell">
      {/* Kling-Styled Chapter Stepper Bar (Shown Automatically for 2+ min Chapter Projects) */}
      {isChapterMode && (
        <ChapterStrip
          chapters={chapters}
          shots={allShots}
          activeChapterId={activeChapter?.id ?? null}
          worldLock={worldLock}
          worldElementCount={worldElements.length}
          worldOpen={worldOpen}
          masterOpen={masterPanelOpen}
          onSelectChapter={(chId) => {
            setActiveChapter(project.id, chId);
            setWorldPanelOverride(false);
            setMasterPanelOpen(false);
            setSelectedShotId(null);
          }}
          onToggleWorld={() => {
            setMasterPanelOpen(false);
            setWorldPanelOverride(!worldOpen);
          }}
          onToggleMaster={() => {
            setWorldPanelOverride(false);
            setMasterPanelOpen((v) => !v);
          }}
          onAddChapter={() => {
            const created = addChapter(project.id);
            setActiveChapter(project.id, created.id);
          }}
        />
      )}

      {/* Calm 3-Step Self-Paced Guide Track (Short-Video Mode) */}
      {!isChapterMode && (
        <div className="cm-guide-bar">
          <div className="cm-guide-steps">
            <span className="cm-step" data-done={elements.length > 0}>
              <span className="cm-step-dot">
                {elements.length > 0 ? <SvgIcon d={I.check} size={11} /> : "1"}
              </span>
              <span>{t.canvas.stepElements}</span>
            </span>
            <span className="cm-step-sep" aria-hidden="true">
              <SvgIcon d={I.right} size={12} />
            </span>
            <span className="cm-step" data-active={!anyVid} data-done={anyVid}>
              <span className="cm-step-dot">
                {anyVid ? <SvgIcon d={I.check} size={11} /> : "2"}
              </span>
              <span>{t.canvas.stepShots}</span>
            </span>
            <span className="cm-step-sep" aria-hidden="true">
              <SvgIcon d={I.right} size={12} />
            </span>
            <span className="cm-step" data-active={anyVid && !masterDone} data-done={masterDone}>
              <span className="cm-step-dot">
                {masterDone ? <SvgIcon d={I.check} size={11} /> : "3"}
              </span>
              <span>{t.canvas.stepMaster}</span>
            </span>
          </div>
          <span className="cm-guide-hint">
            {advancedMode ? t.canvas.advancedHint : t.canvas.calmHint}
          </span>
        </div>
      )}

      {/* Active Chapter Context Bar (Cost Meter + Continuity Handoff + Re-plan) */}
      {isChapterMode && !worldOpen && !masterPanelOpen && activeChapter && (
        <div className="ch-context-bar">
          <div className="ch-context-left">
            <span className="ch-context-title">{activeChapter.title}</span>
            {activeChapter.summary && (
              <span className="ch-context-sum" title={activeChapter.summary}>
                {activeChapter.summary}
              </span>
            )}
          </div>
          <div className="ch-context-right">
            {activeChapter.index > 0 && (
              <label className="ch-handoff-toggle" title={t.chapters.continuityActive}>
                <input
                  type="checkbox"
                  checked={activeChapter.continuityFromPrev}
                  onChange={(e) =>
                    updateChapter(project.id, activeChapter.id, {
                      continuityFromPrev: e.target.checked,
                    })
                  }
                />
                <span>{t.chapters.continuityToggle}</span>
              </label>
            )}
            {chapterEstUsd !== null && projectEstUsd !== null && (
              <span className="ch-cost-meter cm-mono">
                {t.chapters.chapterCost}: ~{formatUsd(chapterEstUsd)} · {t.chapters.projectCost}: ~
                {formatUsd(projectEstUsd)}
              </span>
            )}
            {shots.length > 0 && (
              <button
                type="button"
                className="cm-btn-ghost cm-btn-xs"
                disabled={expandingChapterId === activeChapter.id}
                onClick={() => onExpandChapter(activeChapter.id)}
              >
                {expandingChapterId === activeChapter.id
                  ? t.chapters.expandingChapter
                  : t.chapters.reExpandChapter}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Chapter Crew Orchestrator Bar (Batch Voice + Auto-Fit, Keyframes, Approved Videos) */}
      {isChapterMode && !worldOpen && !masterPanelOpen && activeChapter && shots.length > 0 && (
        <ChapterCrewBar
          projectId={project.id}
          aspectRatio={project.aspectRatio}
          chapter={activeChapter}
          shots={shots}
          elements={visibleElements}
          worldLock={worldLock}
          defaultVoiceActorId={defaultChapterVoiceId}
          prevChapterLastFrameUrl={prevChapterLastFrameUrl}
        />
      )}

      {/* Undo Bar */}
      {deletedShot && (
        <div className="cm-undo-bar" role="status" aria-live="polite">
          <span>{t.canvas.undoRemoved}</span>
          <button type="button" className="cm-btn-accent-soft" onClick={undoDeleteShot}>
            {t.canvas.undoBtn}
          </button>
          <button
            type="button"
            className="cm-icon-btn"
            aria-label={t.canvas.cancel}
            onClick={() => setDeletedShot(null)}
          >
            <SvgIcon d={I.x} size={12} />
          </button>
        </div>
      )}

      {/* Step 2: Universal Continuity Lock Panel */}
      {worldOpen ? (
        <div className="wl-scroll-wrap">
          <WorldLockPanel
            projectId={project.id}
            chapters={chapters}
            worldLock={worldLock}
            worldElements={worldElements}
            onUpdateChapter={(chId, patch) => updateChapter(project.id, chId, patch)}
            onReorderChapter={(chId, dir) => reorderChapter(project.id, chId, dir)}
            onRemoveChapter={(chId) => {
              removeChapter(project.id, chId);
              setShots(
                project.id,
                allShots.filter((s) => s.chapterId !== chId),
              );
              setMasterSettings(project.id, { masterVideoUrl: undefined });
            }}
            onAddChapter={() => addChapter(project.id)}
            onUpdateStyleNote={(styleNote) => patchWorldLock(project.id, { styleNote })}
            onAttachElement={(elementId) => attachElementToWorld(project.id, elementId)}
            onDetachElement={(elementId) => detachElementFromWorld(project.id, elementId)}
            onLockAndStart={handleLockAndStart}
            onGenerateRefImage={generateRefImageForElement}
            onScanStatus={onScanStatus}
          />
        </div>
      ) : isChapterMode && masterPanelOpen ? (
        /* Step 4: Two-Stage Full Master Stitch Summary Panel */
        <div className="wl-scroll-wrap">
          <div className="wl-panel">
            <div className="wl-head">
              <div>
                <div className="wl-eyebrow">
                  <span>{t.chapters.modeLabel}</span>
                  <span className="cm-mono">
                    · {assembledChaptersCount}/{chapters.length} {t.chapters.statusAssembled}
                  </span>
                </div>
                <h2 className="wl-title">{t.chapters.fullMasterTitle}</h2>
                <p className="wl-sub">{t.chapters.fullMasterSub}</p>
              </div>
              <div className="wl-head-actions">
                <button
                  type="button"
                  className="cm-btn-surface"
                  onClick={onExportManifest}
                >
                  {t.canvas.davinciManifest} (v2)
                </button>
                <button
                  type="button"
                  className="kl-generate-cta wl-lock-cta"
                  disabled={stitchingMaster || assembledChaptersCount === 0}
                  onClick={onStitchMaster}
                >
                  <span>
                    {stitchingMaster ? t.chapters.stitchingNow : t.chapters.stitchNow}
                  </span>
                </button>
              </div>
            </div>

            {/* Chapter Readiness List */}
            <div className="ms-grid">
              {chapters.map((ch) => {
                const chShots = allShots.filter((s) => s.chapterId === ch.id);
                const chVidReady = chShots.filter((s) => Boolean(s.videoUrl)).length;
                const chVoReady = chShots.filter((s) => Boolean(s.voiceAudioUrl)).length;
                const chDur =
                  chShots.length > 0
                    ? chShots.reduce((s, sh) => s + sh.duration, 0)
                    : ch.targetDuration;
                const st = deriveChapterStatus(ch, allShots);
                return (
                  <div key={ch.id} className="ms-row" data-assembled={Boolean(ch.chapterVideoUrl)}>
                    <div className="ms-row-info">
                      <span className="cm-mono wl-ch-num">
                        {String(ch.index + 1).padStart(2, "0")}
                      </span>
                      <div>
                        <div className="ms-row-title">{ch.title}</div>
                        <div className="ms-row-meta cm-mono">
                          {chDur}{locale === "mn" ? "с" : "s"} · {chVidReady}/{chShots.length}{" "}
                          {locale === "mn" ? "видео" : "video"} · {chVoReady}/
                          {chShots.length} {locale === "mn" ? "дуу" : "vo"}
                        </div>
                      </div>
                    </div>
                    <div className="ms-row-actions">
                      <span className="ms-status-pill" data-status={st}>
                        {st === "assembled"
                          ? `✓ ${t.chapters.statusAssembled}`
                          : st === "videos_ready"
                            ? t.chapters.statusVideos
                            : st === "keyframes_approved"
                              ? t.chapters.statusKeyframes
                              : st === "shots_ready"
                                ? t.chapters.statusShots
                                : t.chapters.statusOutline}
                      </span>
                      <button
                        type="button"
                        className="cm-btn-ghost cm-btn-xs"
                        onClick={() => {
                          setActiveChapter(project.id, ch.id);
                          setMasterPanelOpen(false);
                        }}
                      >
                        {t.hub.openCanvas}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Transition & Loudness Controls */}
            <div className="ms-controls">
              <div className="ms-ctrl-group">
                <span className="wl-section-title">{t.chapters.transitionLabel}</span>
                <div className="kl-set-chips">
                  {(
                    [
                      { id: "cut", label: t.chapters.transCut },
                      { id: "fade", label: t.chapters.transFade },
                      { id: "dip_black", label: t.chapters.transDipBlack },
                    ] as Array<{ id: MasterTransition; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="kl-chip"
                      data-active={masterSettings.transition === opt.id}
                      onClick={() =>
                        setMasterSettings(project.id, { transition: opt.id })
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ms-ctrl-group">
                <span className="wl-section-title">{t.chapters.loudnessLabel}</span>
                <div className="kl-set-chips">
                  {(
                    [
                      { val: -14, label: t.chapters.lufsSocial },
                      { val: -16, label: t.chapters.lufsFilm },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      className="kl-chip"
                      data-active={masterSettings.targetLufs === opt.val}
                      onClick={() =>
                        setMasterSettings(project.id, { targetLufs: opt.val })
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {assembledChaptersCount === 0 && (
              <p className="cm-master-note">{t.chapters.needChapterVideo}</p>
            )}

            {(masterSettings.masterVideoUrl || latestMasterUrl) && (
              <div className="ms-preview-box">
                <video
                  className="ms-master-video"
                  src={masterSettings.masterVideoUrl || latestMasterUrl || ""}
                  controls
                  playsInline
                  preload="metadata"
                />
                <button
                  type="button"
                  className="cm-btn-sage"
                  onClick={() =>
                    void saveFile(
                      masterSettings.masterVideoUrl || latestMasterUrl || "",
                      `${project.name}-full-master.mp4`,
                    )
                  }
                >
                  <SvgIcon d={I.download} size={13} />
                  <span>{t.canvas.downloadMp4}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
      /* Main Stage */
      <div
        className="cm-stage-viewport"
        data-panning={spaceDown}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setSelectedShotId(null);
          onViewportPointerDown(e);
        }}
        onPointerMove={onViewportPointerMove}
        onPointerUp={onViewportPointerUp}
      >
        {shots.length === 0 ? (
          isChapterMode && activeChapter ? (
            <div className="ch-empty-expand">
              <div className="wl-eyebrow">
                <span>
                  {t.chapters.chapterPrefix} {activeChapter.index + 1} / {chapters.length}
                </span>
                <span className="cm-mono">· ~{activeChapter.targetDuration}s</span>
              </div>
              <h2 className="wl-title">{activeChapter.title}</h2>
              {activeChapter.summary && <p className="ch-empty-sum">{activeChapter.summary}</p>}
              {visibleElements.length > 0 && (
                <div className="ch-locked-chips">
                  <span className="ch-locked-label">🔒 {t.chapters.lockedBadge}:</span>
                  {visibleElements.map((el) => (
                    <span key={el.id} className="cm-mono wl-handle-pill">
                      @{el.handle}
                    </span>
                  ))}
                </div>
              )}
              <div className="ch-empty-actions">
                <button
                  type="button"
                  className="kl-generate-cta"
                  disabled={expandingChapterId === activeChapter.id}
                  onClick={() => onExpandChapter(activeChapter.id)}
                >
                  <span>
                    {expandingChapterId === activeChapter.id
                      ? t.chapters.expandingChapter
                      : t.chapters.expandChapter}
                  </span>
                </button>
                <button
                  type="button"
                  className="cm-btn-surface"
                  onClick={() =>
                    addShot(project.id, {
                      chapterId: activeChapter.id,
                      voiceActorId: defaultChapterVoiceId,
                    })
                  }
                >
                  + {t.canvas.addFirstShot}
                </button>
              </div>
            </div>
          ) : (
            <StarterTemplates
              onSelectTemplate={applyStarterTemplate}
              onAddFirstShot={() => addShot(project.id)}
              onOpenDirector={() => setCopilotTab("director")}
            />
          )
        ) : (
          <div
            ref={stageRef}
            className="cm-stage-transform"
            style={{
              transform: `translate(${canvasView.panX}px, ${canvasView.panY}px) scale(${canvasView.zoom})`,
            }}
          >
            <svg className="cm-wire-svg" aria-hidden="true">
              {wirePaths.map((w, idx) => (
                <path key={idx} d={w.d} className="cm-wire-path" data-tone={w.tone} />
              ))}
            </svg>

            <div className="cm-pipeline">
              {/* Lane 1: @Elements */}
              <section
                className="cm-lane-elements"
                aria-label={t.canvas.elementsLane}
                data-tour="canvas-elements"
              >
                <div className="cm-lane-head">
                  <span>
                    {isChapterMode && worldLock.locked ? "🔒 " : ""}
                    {t.canvas.elementsLane}
                  </span>
                  <span className="cm-mono">{visibleElements.length}</span>
                </div>

                {visibleElements.map((el) => {
                  const active = selectedHandle === el.handle;
                  return (
                    <div key={el.id} className="cm-node cm-el-card" data-active={active}>
                      <button
                        type="button"
                        className="cm-el-hit"
                        onClick={() => insertHandle(el.handle)}
                      >
                        <div className="cm-el-frame">
                          {el.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={el.imageUrl} alt={el.name} width={220} height={124} />
                          ) : (
                            <span className="cm-el-placeholder">
                              <SvgIcon d={I.image} size={18} />
                            </span>
                          )}
                          <span className="cm-plate cm-mono cm-el-handle">@{el.handle}</span>
                          {el.locked && (
                            <span className="cm-plate ch-el-lock-badge" title={t.chapters.lockedBadge}>
                              🔒
                            </span>
                          )}
                        </div>
                        <div className="cm-el-meta">
                          <div className="cm-el-name">{el.name}</div>
                          {el.description && <p className="cm-el-desc">{el.description}</p>}
                        </div>
                      </button>
                      <span
                        data-port-el-out={el.id}
                        className="cm-port cm-port-right"
                        data-active={active}
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}

                {addingElement ? (
                  <form className="cm-node cm-el-form" onSubmit={handleSaveElement}>
                    <select
                      aria-label="Element type"
                      value={elKind}
                      onChange={(e) => setElKind(e.target.value as ElementKind)}
                      className="cm-input"
                    >
                      <option value="character">{t.elements.typeCharacter}</option>
                      <option value="location">{t.elements.typeLocation}</option>
                      <option value="prop">{t.elements.typeProp}</option>
                      <option value="style">{t.elements.typeStyle}</option>
                      <option value="narrator">{t.elements.typeNarrator}</option>
                      <option value="brand">{t.elements.typeBrand}</option>
                    </select>
                    <input
                      className="cm-input"
                      placeholder={t.canvas.elementName}
                      value={elName}
                      onChange={(e) => setElName(e.target.value)}
                      required
                    />
                    <input
                      className="cm-input cm-mono"
                      placeholder={t.canvas.elementHandle}
                      value={elHandle}
                      onChange={(e) => setElHandle(e.target.value)}
                    />
                    <input
                      className="cm-input"
                      placeholder={t.canvas.elementDesc}
                      value={elDesc}
                      onChange={(e) => setElDesc(e.target.value)}
                    />
                    <label className="cm-btn-surface cm-file-btn">
                      <SvgIcon d={I.upload} size={12} />
                      <span>{elImg ? "OK" : t.canvas.uploadKeyframe}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (!f) return;
                          const url = await uploadSafe(f);
                          if (url) setElImg(url);
                        }}
                      />
                    </label>
                    <div className="cm-row-end">
                      <button
                        type="button"
                        className="cm-btn-ghost"
                        onClick={() => setAddingElement(false)}
                      >
                        {t.canvas.cancel}
                      </button>
                      <button type="submit" className="cm-btn-accent">
                        {t.canvas.saveElement}
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="cm-dashed-btn"
                    onClick={() => setAddingElement(true)}
                  >
                    <SvgIcon d={I.plus} size={13} />
                    <span>{t.canvas.addElement}</span>
                  </button>
                )}
              </section>

              {/* Lane 2: Shot Nodes */}
              <section
                className="cm-lane-shots"
                aria-label={t.canvas.stepShots}
                data-tour="canvas-shots"
              >
                {shots.map((shot, idx) => {
                  const stage = getShotStage(shot);
                  const isSelected = selectedShotId === shot.id;
                  const estUsd = estimateGenerationCostUsd(shot.modelId, { duration: shot.duration }, 1);
                  const fit = checkSyllableFit(shot.subtitle, shot.duration);
                  const warnings = advancedMode ? auditMongolianLine(shot.subtitle) : [];
                  const offset = projectNodePos[shot.id];
                  const nodeStyle = offset
                    ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
                    : undefined;

                  return (
                    <article
                      key={shot.id}
                      className="cm-node cm-shot-card"
                      data-active={isSelected || stage === "planned" || stage === "video"}
                      data-selected={isSelected}
                      data-done={stage === "done"}
                      data-dragging={draggingNodeId === shot.id}
                      style={nodeStyle}
                      onMouseDown={() => setSelectedShotId(shot.id)}
                      onFocus={() => setSelectedShotId(shot.id)}
                    >
                      <span data-port-shot-in={shot.id} className="cm-port cm-port-left" aria-hidden="true" />
                      <span
                        data-port-shot-out={shot.id}
                        className="cm-port cm-port-right"
                        data-active={Boolean(shot.videoUrl)}
                        aria-hidden="true"
                      />

                      <div
                        className="cm-shot-head cm-drag-handle"
                        onPointerDown={(e) => startNodeDrag(shot.id, e)}
                        onPointerMove={moveNodeDrag}
                        onPointerUp={endNodeDrag}
                        onPointerCancel={endNodeDrag}
                      >
                        <div className="cm-shot-title-wrap">
                          <span className="cm-mono cm-shot-index">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <input
                            aria-label={t.storyboard.shotTitle}
                            className="cm-shot-title-input"
                            value={shot.title}
                            onChange={(e) =>
                              updateShot(project.id, shot.id, { title: e.target.value })
                            }
                          />
                        </div>
                        <div className="cm-shot-tools">
                          <button
                            type="button"
                            className="cm-icon-btn"
                            aria-label={t.canvas.shotComment}
                            aria-pressed={commentShotId === shot.id}
                            title={t.canvas.shotComment}
                            onClick={() => {
                              setCommentShotId(commentShotId === shot.id ? null : shot.id);
                              setCommentText("");
                            }}
                          >
                            <SvgIcon d={I.comment} size={12} />
                          </button>
                          <button
                            type="button"
                            className="cm-icon-btn"
                            disabled={idx === 0}
                            aria-label="Move shot left"
                            onClick={() => moveShot(idx, -1)}
                          >
                            <SvgIcon d={I.left} size={12} />
                          </button>
                          <button
                            type="button"
                            className="cm-icon-btn"
                            disabled={idx === shots.length - 1}
                            aria-label="Move shot right"
                            onClick={() => moveShot(idx, 1)}
                          >
                            <SvgIcon d={I.right} size={12} />
                          </button>
                          <button
                            type="button"
                            className="cm-icon-btn"
                            aria-label="Remove shot"
                            onClick={() => softDeleteShot(shot, idx)}
                          >
                            <SvgIcon d={I.x} size={12} />
                          </button>
                        </div>
                      </div>

                      <div className="cm-shot-body">
                        <div className="cm-shot-frame">
                          {shot.videoUrl ? (
                            <video src={shot.videoUrl} controls playsInline preload="metadata" />
                          ) : shot.keyframeUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={shot.keyframeUrl} alt={shot.title} width={296} height={166} />
                          ) : (
                            <div className="cm-frame-empty">
                              <SvgIcon d={I.image} size={18} />
                              <span>{t.canvas.keyframeEmpty}</span>
                            </div>
                          )}

                          <span className="cm-plate cm-stage-badge" data-stage={stage}>
                            {stage === "done" && <SvgIcon d={I.check} size={11} />}
                            <span>{stageLabelMap[stage]}</span>
                          </span>
                          <span className="cm-plate cm-mono cm-dur-badge">
                            00:{String(shot.duration).padStart(2, "0")}
                          </span>
                        </div>

                        <textarea
                          rows={2}
                          aria-label={t.canvas.shotPlaceholder}
                          className="cm-textarea"
                          placeholder={t.canvas.shotPlaceholder}
                          value={shot.prompt}
                          onChange={(e) =>
                            updateShot(project.id, shot.id, { prompt: e.target.value })
                          }
                        />

                        <div className="cm-sub-wrap">
                          <input
                            aria-label={t.storyboard.subtitleLine}
                            className="cm-input"
                            placeholder={t.canvas.subtitlePlaceholder}
                            value={shot.subtitle}
                            onChange={(e) =>
                              updateShot(project.id, shot.id, { subtitle: e.target.value })
                            }
                          />
                          {advancedMode && shot.subtitle.trim() && (
                            <div className="cm-sub-meta">
                              <span
                                className="cm-mono"
                                style={{ color: fit.fits ? "var(--sage)" : "var(--danger)" }}
                              >
                                {fit.fits ? "✓" : "!"} ~{fit.estimatedDurationSec.toFixed(1)}s / {shot.duration}s
                              </span>
                              {warnings.length > 0 && (
                                <span
                                  className="cm-warn-tag"
                                  title={warnings.map((w) => (locale === "mn" ? w.messageMn : w.messageEn)).join("\n")}
                                >
                                  {warnings.length} {locale === "mn" ? "зөвлөмж" : "style"}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {commentShotId === shot.id && (
                          <div className="cm-revise">
                            <input
                              type="text"
                              className="cm-input"
                              aria-label={t.canvas.shotComment}
                              placeholder={t.canvas.shotCommentPlaceholder}
                              value={commentText}
                              onChange={(e) => setCommentText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void submitShotComment(shot);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="cm-btn-accent cm-btn-xs"
                              disabled={revisingShotId === shot.id || !commentText.trim()}
                              onClick={() => void submitShotComment(shot)}
                            >
                              {revisingShotId === shot.id
                                ? t.canvas.revisingShot
                                : t.canvas.applyEdit}
                            </button>
                          </div>
                        )}

                        <div className="cm-voice-strip">
                          <Waveform active={Boolean(shot.voiceAudioUrl)} />
                          <div className="cm-voice-actions">
                            <button
                              type="button"
                              className="cm-btn-ghost cm-btn-xs"
                              disabled={ttsShotId === shot.id}
                              onClick={() => void generateVoiceForShot(shot)}
                            >
                              <SvgIcon d={I.spark} size={11} />
                              <span>
                                {ttsShotId === shot.id
                                  ? t.canvas.voiceMaking
                                  : shot.voiceAudioUrl
                                    ? t.canvas.voiceReady
                                    : t.canvas.voiceAdd}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="cm-icon-btn"
                              aria-label={
                                recordingShotId === shot.id
                                  ? t.canvas.stopRecord
                                  : t.canvas.recordVoice
                              }
                              onClick={() => void toggleMic(shot.id)}
                            >
                              <SvgIcon d={I.mic} size={12} />
                            </button>
                            <label className="cm-icon-btn cm-file-icon" aria-label={t.canvas.uploadAudio}>
                              <SvgIcon d={I.upload} size={12} />
                              <input
                                type="file"
                                accept="audio/wav,audio/mpeg,audio/mp4,audio/ogg,audio/webm"
                                hidden
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = "";
                                  if (!f) return;
                                  const url = await uploadSafe(f);
                                  if (url) updateShot(project.id, shot.id, { voiceAudioUrl: url });
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {shot.voiceAudioUrl && (
                          <audio className="cm-audio" controls preload="none" src={shot.voiceAudioUrl} />
                        )}
                        {ttsStatus[shot.id] && (
                          <div
                            className="cm-tts-note"
                            data-ok={ttsStatus[shot.id]!.ok}
                            role="status"
                            aria-live="polite"
                          >
                            {ttsStatus[shot.id]!.text}
                          </div>
                        )}
                        {reviseStatus[shot.id] && (
                          <div
                            className="cm-tts-note"
                            data-ok={reviseStatus[shot.id]!.ok}
                            role="status"
                            aria-live="polite"
                          >
                            {reviseStatus[shot.id]!.text}
                          </div>
                        )}

                        {advancedMode && (
                          <div className="cm-adv-row">
                            <select
                              aria-label="Voice actor"
                              className="cm-input cm-input-sm"
                              value={shot.voiceActorId ?? VOICE_CAST[0]!.id}
                              onChange={(e) =>
                                updateShot(project.id, shot.id, { voiceActorId: e.target.value })
                              }
                            >
                              {VOICE_CAST.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {locale === "mn" ? a.labelMn : a.labelEn}
                                </option>
                              ))}
                            </select>
                            <select
                              aria-label="Acting state"
                              className="cm-input cm-input-sm"
                              value={shot.actingStateId ?? ACTING_STATES[0]!.id}
                              onChange={(e) =>
                                updateShot(project.id, shot.id, { actingStateId: e.target.value })
                              }
                            >
                              {ACTING_STATES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {locale === "mn" ? st.labelMn : st.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="cm-shot-actions">
                          {stage === "planned" ? (
                            <>
                              <div className="cm-btn-row">
                                <button
                                  type="button"
                                  className="cm-btn-accent cm-grow"
                                  onClick={() => launchKeyframeForShot(shot, idx)}
                                >
                                  <SvgIcon d={I.spark} size={12} />
                                  <span>{t.canvas.createKeyframe}</span>
                                </button>
                                <label className="cm-btn-surface cm-file-btn" title={t.canvas.uploadKeyframe}>
                                  <SvgIcon d={I.upload} size={12} />
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                    hidden
                                    onChange={async (e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = "";
                                      if (!f) return;
                                      const url = await uploadSafe(f);
                                      if (url)
                                        updateShot(project.id, shot.id, {
                                          keyframeUrl: url,
                                          keyframeApproved: false,
                                        });
                                    }}
                                  />
                                </label>
                              </div>
                              <div className="cm-lock-note">
                                <SvgIcon d={I.lock} size={11} />
                                <span>{t.canvas.videoLocked}</span>
                              </div>
                            </>
                          ) : stage === "review" ? (
                            <>
                              <button
                                type="button"
                                className="cm-btn-sage cm-full"
                                onClick={() =>
                                  updateShot(project.id, shot.id, { keyframeApproved: true })
                                }
                              >
                                <SvgIcon d={I.check} size={12} />
                                <span>{t.canvas.approveKeyframe}</span>
                              </button>
                              <div className="cm-lock-note">
                                <SvgIcon d={I.lock} size={11} />
                                <span>{t.canvas.videoLocked}</span>
                              </div>
                            </>
                          ) : (
                            <div className="cm-btn-row">
                              <button
                                type="button"
                                className={stage === "video" ? "cm-btn-accent cm-grow" : "cm-btn-surface cm-grow"}
                                onClick={() => launchVideoForShot(shot)}
                              >
                                <SvgIcon d={stage === "video" ? I.film : I.check} size={12} />
                                <span>
                                  {stage === "video" ? t.canvas.createVideo : t.canvas.rerenderVideo}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="cm-btn-ghost cm-btn-xs"
                                title={t.canvas.unapprove}
                                onClick={() =>
                                  updateShot(project.id, shot.id, { keyframeApproved: false })
                                }
                              >
                                {t.canvas.unapprove}
                              </button>
                            </div>
                          )}
                        </div>

                        {advancedMode && (
                          <div className="cm-shot-foot cm-mono">
                            <span>{shot.modelId}</span>
                            <span>{estUsd !== null ? formatUsd(estUsd) : "—"}</span>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}

                <button
                  type="button"
                  className="cm-add-shot-slot"
                  onClick={() =>
                    addShot(
                      project.id,
                      isChapterMode && activeChapter
                        ? { chapterId: activeChapter.id, voiceActorId: defaultChapterVoiceId }
                        : undefined,
                    )
                  }
                >
                  <SvgIcon d={I.plus} size={16} />
                  <span>{t.canvas.addShot}</span>
                </button>
              </section>

              {/* Lane 3: Final Master Card */}
              <section
                className="cm-lane-master"
                aria-label={t.canvas.masterTitle}
                data-tour="canvas-master"
              >
                <div className="cm-lane-head">
                  <span>{t.canvas.masterTitle}</span>
                  {advancedMode && <span className="cm-mono">{targetLufs} LUFS</span>}
                </div>

                <div
                  className="cm-node cm-master-card"
                  data-active={readyVideos > 0}
                  data-dragging={draggingNodeId === "master"}
                  style={
                    projectNodePos["master"]
                      ? {
                          transform: `translate3d(${projectNodePos["master"].x}px, ${projectNodePos["master"].y}px, 0)`,
                        }
                      : undefined
                  }
                >
                  <span
                    data-port-master-in="master"
                    className="cm-port cm-port-left"
                    data-active={readyVideos > 0}
                    aria-hidden="true"
                  />
                  <div
                    className="cm-master-head cm-drag-handle"
                    onPointerDown={(e) => startNodeDrag("master", e)}
                    onPointerMove={moveNodeDrag}
                    onPointerUp={endNodeDrag}
                    onPointerCancel={endNodeDrag}
                  >
                    <h2 className="cm-display-sub">
                      {isChapterMode && activeChapter
                        ? `${t.chapters.chapterPrefix} ${activeChapter.index + 1}`
                        : t.canvas.masterTitle}
                    </h2>
                    <span className="cm-mono cm-master-dur">
                      {String(Math.floor(totalSec / 60)).padStart(2, "0")}:
                      {String(totalSec % 60).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="cm-filmstrip-wrap">
                    <div className="cm-filmstrip">
                      {shots.map((sh, i) => {
                        const pct = Math.max(14, Math.round((sh.duration / Math.max(1, totalSec)) * 100));
                        return (
                          <div
                            key={sh.id}
                            className="cm-filmstrip-seg"
                            data-ready={Boolean(sh.videoUrl)}
                            style={{ width: `${pct}%` }}
                            title={sh.title}
                          >
                            <span className="cm-mono">{String(i + 1).padStart(2, "0")}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="cm-mono cm-filmstrip-meta">
                      <span>00:00</span>
                      <span>
                        {readyVideos}/{shots.length} {locale === "mn" ? "видео" : "video"} ·{" "}
                        {readyVoices}/{shots.length} {locale === "mn" ? "дуу" : "vo"}
                      </span>
                    </div>
                  </div>

                  {activeMasterPreviewUrl && (
                    <video
                      className="cm-master-video"
                      src={activeMasterPreviewUrl}
                      controls
                      playsInline
                      preload="metadata"
                    />
                  )}

                  <button
                    type="button"
                    className="cm-btn-accent cm-full"
                    disabled={assembling || readyVideos === 0}
                    onClick={() => {
                      if (isChapterMode && activeChapter) {
                        onAssembleChapter(activeChapter.id);
                      } else {
                        onAssemble();
                      }
                    }}
                  >
                    <SvgIcon d={I.film} size={13} />
                    <span>
                      {assembling
                        ? isChapterMode
                          ? t.chapters.assemblingChapter
                          : t.canvas.assemblingBtn
                        : isChapterMode
                          ? t.chapters.assembleChapter
                          : t.canvas.assembleBtn}
                    </span>
                  </button>

                  {isChapterMode && (
                    <button
                      type="button"
                      className="cm-btn-surface cm-full"
                      onClick={() => {
                        setWorldPanelOverride(false);
                        setMasterPanelOpen(true);
                      }}
                    >
                      <span>
                        🎬 {t.chapters.fullMasterTab} ({assembledChaptersCount}/{chapters.length})
                      </span>
                    </button>
                  )}

                  {activeMasterPreviewUrl && (
                    <button
                      type="button"
                      className="cm-btn-sage cm-full"
                      onClick={() =>
                        void saveFile(
                          activeMasterPreviewUrl,
                          isChapterMode && activeChapter
                            ? `${project.name}-ch-${activeChapter.index + 1}.mp4`
                            : `${project.name}-master.mp4`,
                        )
                      }
                    >
                      <SvgIcon d={I.download} size={13} />
                      <span>{t.canvas.downloadMp4}</span>
                    </button>
                  )}

                  <p className="cm-master-note">
                    {activeMasterPreviewUrl
                      ? isChapterMode
                        ? t.chapters.chapterPreviewReady
                        : t.canvas.masterReadyNote
                      : readyVideos > 0
                        ? t.canvas.masterWaitNote
                        : t.canvas.masterNeedVideo}
                  </p>

                  {advancedMode && (
                    <button type="button" className="cm-btn-surface cm-full" onClick={onExportManifest}>
                      <SvgIcon d={I.download} size={12} />
                      <span>{t.canvas.davinciManifest}</span>
                    </button>
                  )}
                </div>
              </section>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Collapsible Recent Unbound Strip */}
      {unboundItems.length > 0 && (
        <div className="cm-unbound-strip">
          <button
            type="button"
            className="cm-btn-ghost cm-btn-xs"
            onClick={() => setUnboundOpen((v) => !v)}
          >
            <span>
              {t.canvas.recentUnbound} ({unboundItems.length})
            </span>
          </button>
          {unboundOpen && (
            <div className="cm-unbound-list">
              {unboundItems.map((rec) => (
                <div key={rec.id} className="cm-unbound-chip">
                  <span className="cm-unbound-name">{rec.prompt || rec.modelLabel}</span>
                  {shots[0] && (
                    <button
                      type="button"
                      className="cm-btn-accent-soft cm-btn-xs"
                      onClick={() => {
                        const url = rec.urls[0]!;
                        const target =
                          (selectedShotId ? shots.find((s) => s.id === selectedShotId) : undefined) ??
                          shots[0]!;
                        if (rec.surface === "video") {
                          updateShot(project.id, target.id, { videoUrl: url });
                        } else {
                          updateShot(project.id, target.id, {
                            keyframeUrl: url,
                            keyframeApproved: false,
                          });
                        }
                      }}
                    >
                      {t.canvas.assignToShot}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <button type="button" className="cm-btn-ghost cm-btn-xs" onClick={onOpenGallery}>
            {t.canvas.openGallery}
          </button>
        </div>
      )}
    </div>
  );
}
