"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildGroundedModelProposal,
  type ModelProposal,
  type ModelProposalOption,
} from "@/generation/catalog/agent-models";
import { OPENROUTER_MODELS } from "@/generation/catalog/openrouter-models";
import {
  estimateChapterBatchCostUsd,
  runBatchElementSheetsCrew,
  runBatchKeyframesCrew,
  runBatchVideosCrew,
  runBatchVoiceCrew,
  type CrewProgress,
  type CrewStage,
} from "@/generation/crew-orchestrator";
import { ACCEPT_UPLOAD_ATTR } from "@/generation/file-safety";
import { formatUsd } from "@/generation/pricing";
import {
  DEFAULT_MASTER_SETTINGS,
  DEFAULT_WORLD_LOCK,
  EMPTY_CHAPTERS,
  deriveChapterStatus,
  useChapters,
  type ProjectChapter,
} from "@/generation/stores/chapters";
import { useCinema } from "@/generation/stores/cinema";
import {
  useElements,
  type ElementKind,
} from "@/generation/stores/elements";
import { useActiveProject, type ContentFormat } from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";
import { useWorkspace } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale } from "@/i18n";

import { AgentModelPicker } from "./agent-model-picker";
import { saveFile } from "./download";
import { AudioIcon, CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "./icons";

type DirectorFeedItem = {
  id: string;
  role: "agent" | "user";
  text: string;
  shotTitle?: string;
  ts: number;
};

type PermissionGate = {
  kind: "image" | "video";
  pendingRun?:
    | { type: "elements" }
    | { type: "keyframes"; shotIds?: string[] }
    | { type: "videos"; shotIds?: string[] };
};

const VISUAL_KINDS = new Set<ElementKind>(["character", "location", "prop", "brand"]);

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function DirectorStudioCanvas(props: {
  directing: boolean;
  latestMasterUrl: string | null;
  assembling: boolean;
  expandingChapterId: string | null;
  onStartDirector: (
    prompt: string,
    format?: ContentFormat,
    options?: {
      targetDuration?: number;
      uploadedScript?: string;
      conversationMemory?: string;
      stayInDirector?: boolean;
    },
  ) => Promise<void>;
  onExpandChapter: (chapterId: string) => Promise<void>;
  onAssembleChapter: (chapterId: string) => Promise<void>;
  onAssembleFinal: () => Promise<void>;
  onStitchMaster: () => Promise<void>;
  onScanStatus: (phase: UploadScanPhase) => void;
  onBackToPrompt?: () => void;
}) {
  const {
    directing,
    latestMasterUrl,
    assembling,
    expandingChapterId,
    onStartDirector,
    onExpandChapter,
    onAssembleChapter,
    onAssembleFinal,
    onStitchMaster,
    onScanStatus,
    onBackToPrompt,
  } = props;

  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";
  const project = useActiveProject();
  const agentModelId = useWorkspace((s) => s.agentModelId);

  const chapters = useChapters((s) => s.chaptersByProject[project.id] ?? EMPTY_CHAPTERS);
  const activeChapterId = useChapters((s) => s.activeChapterByProject[project.id] ?? null);
  const setActiveChapter = useChapters((s) => s.setActiveChapter);
  const worldLock = useChapters((s) => s.worldLockByProject[project.id] ?? DEFAULT_WORLD_LOCK);
  const attachElementToWorld = useChapters((s) => s.attachElementToWorld);
  const masterSettings = useChapters(
    (s) => s.masterSettingsByProject[project.id] ?? DEFAULT_MASTER_SETTINGS,
  );

  const allShots = useStoryboard((s) => s.shotsByProject[project.id] ?? EMPTY_SHOTS);
  const updateShot = useStoryboard((s) => s.updateShot);

  const allElements = useElements((s) => s.elements);
  const addElement = useElements((s) => s.addElement);
  const updateElement = useElements((s) => s.updateElement);

  const filmSetup = useCinema((s) => s.filmSetup);
  const camera = useCinema((s) => s.camera);
  const colorPalette = useCinema((s) => s.colorPalette);
  const lighting = useCinema((s) => s.lighting);
  const presets = useMemo(
    () => ({ filmSetup, camera, colorPalette, lighting }),
    [filmSetup, camera, colorPalette, lighting],
  );

  const isChapterMode = chapters.length > 0;
  const [chapterFilter, setChapterFilter] = useState<string>("all");
  const activeChapter: ProjectChapter | undefined = useMemo(() => {
    if (!isChapterMode) return undefined;
    if (chapterFilter !== "all") {
      return chapters.find((c) => c.id === chapterFilter) ?? chapters[0];
    }
    return chapters.find((c) => c.id === activeChapterId) ?? chapters[0];
  }, [isChapterMode, chapterFilter, chapters, activeChapterId]);

  const orderedAllShots = useMemo(() => {
    if (!isChapterMode) return allShots;
    return chapters.flatMap((ch) => allShots.filter((s) => s.chapterId === ch.id));
  }, [isChapterMode, chapters, allShots]);

  const visibleShots = useMemo(() => {
    if (!isChapterMode || chapterFilter === "all") return orderedAllShots;
    return allShots.filter((s) => s.chapterId === chapterFilter);
  }, [isChapterMode, chapterFilter, orderedAllShots, allShots]);

  const projectElements = useMemo(() => {
    const worldSet = new Set(worldLock.elementIds);
    return allElements.filter(
      (el) => !el.projectId || el.projectId === project.id || worldSet.has(el.id),
    );
  }, [allElements, project.id, worldLock.elementIds]);

  const missingVisualElements = useMemo(
    () => projectElements.filter((el) => VISUAL_KINDS.has(el.kind) && !el.imageUrl),
    [projectElements],
  );

  const totalDurationSec = useMemo(
    () => orderedAllShots.reduce((acc, s) => acc + (s.duration || 6), 0),
    [orderedAllShots],
  );

  const maxShotDur = useMemo(
    () => visibleShots.reduce((mx, s) => Math.max(mx, s.duration || 6), 6),
    [visibleShots],
  );

  const [zoom, setZoom] = useState(100);
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [revisingShot, setRevisingShot] = useState(false);
  const [agentInput, setAgentInput] = useState("");
  const [rightTab, setRightTab] = useState<"elements" | "vault">("elements");
  const [addingEl, setAddingEl] = useState(false);
  const [elKind, setElKind] = useState<ElementKind>("character");
  const [elName, setElName] = useState("");
  const [elDesc, setElDesc] = useState("");
  const [elImage, setElImage] = useState<string | undefined>(undefined);

  const [imageModelId, setImageModelId] = useState("seedream-5.5");
  const [videoModelId, setVideoModelId] = useState(() =>
    maxShotDur > 8 ? "seedance-2.5" : "veo-3.1-lite",
  );
  const [imageConfirmed, setImageConfirmed] = useState(false);
  const [videoConfirmed, setVideoConfirmed] = useState(false);
  const [permissionGate, setPermissionGate] = useState<PermissionGate | null>(null);

  const [crewStage, setCrewStage] = useState<CrewStage>("idle");
  const [progress, setProgress] = useState<CrewProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [feed, setFeed] = useState<DirectorFeedItem[]>(() => [
    {
      id: "welcome",
      role: "agent",
      text: mn
        ? "Сайн байна уу. Би таны төслийн Хиймэл оюун ухаант найруулагч байна. Голын самбар дээрх аль ч үзэгдэл дээр дарж засварлах сэтгэгдэл бичээрэй — би яг тэр кадрыг өөрчилж шинэчилнэ."
        : "Welcome to Director Studio. Click any scene on the center canvas to leave an edit comment — I will revise and re-render that exact frame or clip.",
      ts: Date.now(),
    },
  ]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const selectedShot = useMemo(
    () => orderedAllShots.find((s) => s.id === selectedShotId) ?? null,
    [orderedAllShots, selectedShotId],
  );

  const finalVideoUrl = masterSettings.masterVideoUrl || latestMasterUrl || null;

  const stats = useMemo(() => {
    const withSub = visibleShots.filter((s) => s.subtitle.trim().length > 0);
    const voiced = withSub.filter((s) => Boolean(s.voiceAudioUrl)).length;
    const keyframes = visibleShots.filter((s) => Boolean(s.keyframeUrl)).length;
    const unapproved = visibleShots.filter((s) => Boolean(s.keyframeUrl) && !s.keyframeApproved).length;
    const approvedReady = visibleShots.filter(
      (s) => s.keyframeApproved && Boolean(s.keyframeUrl) && !s.videoUrl,
    ).length;
    const videos = visibleShots.filter((s) => Boolean(s.videoUrl)).length;
    return {
      voiceTotal: withSub.length,
      voiced,
      pendingVoice: withSub.length - voiced,
      keyframes,
      pendingKeyframes: visibleShots.length - keyframes,
      unapproved,
      approvedReady,
      videos,
    };
  }, [visibleShots]);

  const activeProposal: ModelProposal | null = useMemo(() => {
    if (!permissionGate) return null;
    return buildGroundedModelProposal({
      kind: permissionGate.kind,
      targetDurationSec: maxShotDur,
      reasonMn:
        permissionGate.kind === "image"
          ? "Гол зураг болон лавлах зургуудыг үүсгэхээс өмнө ямар зургийн загвар ашиглахаа сонгож зөвшөөрнө үү."
          : "Батлагдсан үзэгдлүүдийг видео болгохоос өмнө ямар видео загвар ашиглахаа сонгож зөвшөөрнө үү.",
      reasonEn:
        permissionGate.kind === "image"
          ? "Approve an image model before rendering keyframes or reference sheets."
          : "Approve a video model before rendering approved clips.",
    });
  }, [permissionGate, maxShotDur]);

  function pushFeed(role: "agent" | "user", text: string, shotTitle?: string) {
    setFeed((prev) => [
      ...prev.slice(-24),
      { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`, role, text, shotTitle, ts: Date.now() },
    ]);
  }

  function makeSyntheticChapter(shot?: StoryboardShot): ProjectChapter {
    if (shot?.chapterId) {
      const found = chapters.find((c) => c.id === shot.chapterId);
      if (found) return found;
    }
    return (
      activeChapter ?? {
        id: "single-lane",
        index: 0,
        title: project.name,
        summary: project.concept || "",
        targetDuration: project.targetDuration || 60,
        status: "shots_ready",
        continuityFromPrev: false,
      }
    );
  }

  async function runVoiceBatch() {
    if (crewStage !== "idle" || stats.pendingVoice === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("voice");
    pushFeed(
      "agent",
      mn
        ? `Дуу хоолойн багийг эхлүүллээ (${stats.pendingVoice} үзэгдэл). Ярианы уртад клипийн хугацааг автоматаар тааруулна.`
        : `Starting Voice Crew for ${stats.pendingVoice} shots with automatic duration fit.`,
    );
    try {
      const res = await runBatchVoiceCrew({
        projectId: project.id,
        shots: visibleShots,
        videoModelId,
        defaultVoiceActorId: worldLock.defaultVoiceActorId,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Дуу хоолойн баг дууслаа: ${res.completed} амжилттай${res.failed ? `, ${res.failed} алдаатай` : ""}.`
          : `Voice Crew finished: ${res.completed} completed${res.failed ? `, ${res.failed} failed` : ""}.`,
      );
    } finally {
      abortRef.current = null;
      setCrewStage("idle");
    }
  }

  async function runElementsBatch(chosenModel = imageModelId) {
    if (crewStage !== "idle" || missingVisualElements.length === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("elements");
    try {
      const res = await runBatchElementSheetsCrew({
        elements: missingVisualElements,
        imageModelId: chosenModel,
        aspectRatio: project.aspectRatio,
        styleNote: worldLock.styleNote,
        updateElement,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Дүр ба орчны лавлах зураг дууслаа (${res.completed}/${res.total}). Баруун самбарт хадгалагдлаа.`
          : `Element reference sheets ready (${res.completed}/${res.total}) in the right panel.`,
      );
    } finally {
      abortRef.current = null;
      setCrewStage("idle");
    }
  }

  async function runKeyframesBatch(chosenModel = imageModelId, shotIds?: string[]) {
    if (crewStage !== "idle") return;
    const targetShots = shotIds
      ? orderedAllShots
          .filter((s) => shotIds.includes(s.id))
          .map((s) => ({ ...s, keyframeUrl: undefined }))
      : visibleShots;
    if (targetShots.length === 0) return;

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("keyframes");
    try {
      const res = await runBatchKeyframesCrew({
        projectId: project.id,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
        elements: projectElements,
        presets,
        worldLock,
        imageModelId: chosenModel,
        aspectRatio: project.aspectRatio,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Гол зургийн баг дууслаа (${res.completed} зураг). Голын самбар дээр шалгаад өөрчлөх кадр байвал дарж сэтгэгдэл бичээрэй, бэлэн бол батална уу.`
          : `Keyframe Crew finished (${res.completed} frames). Inspect on the center canvas, click any frame to comment, or approve to render videos.`,
      );
    } finally {
      abortRef.current = null;
      setCrewStage("idle");
    }
  }

  async function runVideosBatch(chosenModel = videoModelId, shotIds?: string[]) {
    if (crewStage !== "idle") return;
    const targetShots = shotIds
      ? orderedAllShots
          .filter((s) => shotIds.includes(s.id))
          .map((s) => ({ ...s, videoUrl: undefined }))
      : visibleShots;
    if (targetShots.length === 0) return;

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("videos");
    try {
      const res = await runBatchVideosCrew({
        projectId: project.id,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
        elements: projectElements,
        presets,
        worldLock,
        videoModelId: chosenModel,
        aspectRatio: project.aspectRatio,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Видео баг дууслаа: ${res.completed} клип төслийн санд хадгалагдлаа. Бүх клип бэлэн бол дээд хэсгийн "Эцсийн видео угсрах" товчоор бүрэн видеогоо нэгтгээрэй.`
          : `Video Crew finished: ${res.completed} clips saved to this project. Click Assemble Final Video when ready.`,
      );
    } finally {
      abortRef.current = null;
      setCrewStage("idle");
    }
  }

  function requestGatedRun(
    kind: "image" | "video",
    pendingRun: NonNullable<PermissionGate["pendingRun"]>,
  ) {
    if (kind === "image" && !imageConfirmed) {
      setPermissionGate({ kind: "image", pendingRun });
      return;
    }
    if (kind === "video" && !videoConfirmed) {
      setPermissionGate({ kind: "video", pendingRun });
      return;
    }
    if (pendingRun.type === "elements") void runElementsBatch();
    else if (pendingRun.type === "keyframes") void runKeyframesBatch(imageModelId, pendingRun.shotIds);
    else if (pendingRun.type === "videos") void runVideosBatch(videoModelId, pendingRun.shotIds);
  }

  function confirmPermission(opt: ModelProposalOption) {
    const gate = permissionGate;
    if (!gate) return;
    setPermissionGate(null);
    if (gate.kind === "image") {
      setImageModelId(opt.modelId);
      setImageConfirmed(true);
      if (gate.pendingRun?.type === "elements") void runElementsBatch(opt.modelId);
      else if (gate.pendingRun?.type === "keyframes") {
        void runKeyframesBatch(opt.modelId, gate.pendingRun.shotIds);
      }
    } else {
      setVideoModelId(opt.modelId);
      setVideoConfirmed(true);
      if (gate.pendingRun?.type === "videos") {
        void runVideosBatch(opt.modelId, gate.pendingRun.shotIds);
      }
    }
  }

  async function submitShotComment(target: StoryboardShot, rawComment: string) {
    const clean = rawComment.trim();
    if (!clean || revisingShot) return;
    setRevisingShot(true);
    pushFeed("user", clean, target.title);
    setCommentText("");

    try {
      const res = await fetch("/api/director", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "revise_shot",
          agentModelId,
          projectName: project.name,
          styleNote: worldLock.styleNote,
          elements: projectElements.map((e) => ({
            kind: e.kind,
            name: e.name,
            handle: e.handle,
            description: e.description,
          })),
          shot: {
            id: target.id,
            title: target.title,
            duration: target.duration,
            prompt: target.prompt,
            subtitle: target.subtitle,
            modelId: target.modelId,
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
        throw new Error(data?.error || (mn ? "Үзэгдэл засварлахад алдаа гарлаа." : "Failed to revise scene."));
      }

      const regen = data.regenerateTarget ?? "keyframe";
      updateShot(project.id, target.id, {
        title: data.title ?? target.title,
        duration: data.duration ?? target.duration,
        prompt: data.prompt,
        subtitle: data.subtitle ?? target.subtitle,
        // Clear stale rendered assets for the affected layer so re-render is clean
        ...(regen === "keyframe" ? { keyframeApproved: false } : {}),
        ...(regen === "voice" ? { voiceAudioUrl: undefined } : {}),
      });

      const reply = mn
        ? data.agentReplyMn || "Энэ үзэгдлийн найруулгыг шинэчиллээ."
        : data.agentReplyEn || "Scene direction updated.";
      pushFeed("agent", reply, data.title ?? target.title);
    } catch (err) {
      pushFeed(
        "agent",
        err instanceof Error ? err.message : mn ? "Засвар илгээхэд алдаа гарлаа." : "Revision failed.",
        target.title,
      );
    } finally {
      setRevisingShot(false);
    }
  }

  async function handleAgentSidebarSend() {
    const clean = agentInput.trim();
    if (!clean) return;
    setAgentInput("");
    if (selectedShot) {
      await submitShotComment(selectedShot, clean);
      return;
    }
    pushFeed("user", clean);
    await onStartDirector(clean, project.format, {
      targetDuration: project.targetDuration,
      stayInDirector: true,
    });
    pushFeed(
      "agent",
      mn
        ? "Таны шинэ чиглэлийн дагуу үзэгдлүүдийг шинэчилж голын самбарт байрлууллаа."
        : "Updated scenes on the center canvas according to your direction.",
    );
  }

  async function handleAddElement(e: React.FormEvent) {
    e.preventDefault();
    if (!elName.trim()) return;
    const created = addElement({
      kind: elKind,
      name: elName.trim(),
      handle: elName.trim(),
      description: elDesc.trim(),
      imageUrl: elImage,
      projectId: project.id,
      locked: true,
    });
    attachElementToWorld(project.id, created.id);
    setElName("");
    setElDesc("");
    setElImage(undefined);
    setAddingEl(false);
  }

  async function handleElementFileUpload(file: File) {
    try {
      const up = await uploadMedia(file, { onScanStatus });
      if (up.url) setElImage(up.url);
    } catch {
      // Surfacing handled globally
    }
  }

  const isBusy = crewStage !== "idle" || directing || revisingShot;
  const isVertical = project.aspectRatio === "9:16" || project.aspectRatio === "3:4";

  const imageModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === imageModelId)?.label ?? imageModelId;
  const videoModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === videoModelId)?.label ?? videoModelId;

  const projectRenderedClips = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.videoUrl)),
    [orderedAllShots],
  );
  const projectKeyframes = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.keyframeUrl)),
    [orderedAllShots],
  );
  const projectVoices = useMemo(
    () => orderedAllShots.filter((s) => Boolean(s.voiceAudioUrl)),
    [orderedAllShots],
  );

  const canAssemble = isChapterMode
    ? chapters.some((c) => Boolean(c.chapterVideoUrl)) || projectRenderedClips.length > 0
    : projectRenderedClips.length > 0;

  return (
    <div className="ds-shell">
      {/* LEFT SIDEBAR: Director Agent & Subagent Orchestration */}
      <aside className="ds-left-pane" aria-label={mn ? "Найруулагч агент" : "Director Agent"}>
        <div className="ds-pane-head">
          <div className="ds-pane-title-row">
            <span className="ds-agent-dot" />
            <strong>{mn ? "Найруулагч агент" : "Director Agent"}</strong>
          </div>
          <div className="ds-pane-head-right">
            <AgentModelPicker direction="down" />
            {onBackToPrompt && (
              <button
                type="button"
                className="ds-ghost-btn"
                onClick={onBackToPrompt}
                title={mn ? "Шинэ санаа эхлүүлэх" : "New brief"}
              >
                {mn ? "Шинэ" : "New"}
              </button>
            )}
          </div>
        </div>

        {/* Subagent Crew Compact Controls */}
        <div className="ds-crew-panel">
          <div className="ds-model-row">
            <button
              type="button"
              className="ds-model-chip"
              data-confirmed={imageConfirmed}
              disabled={isBusy}
              onClick={() => setPermissionGate({ kind: "image" })}
            >
              <span>{mn ? "Зураг:" : "Img:"}</span>
              <strong>{imageModelLabel}</strong>
              {imageConfirmed && <CheckIcon size={10} />}
            </button>
            <button
              type="button"
              className="ds-model-chip"
              data-confirmed={videoConfirmed}
              disabled={isBusy}
              onClick={() => setPermissionGate({ kind: "video" })}
            >
              <span>{mn ? "Видео:" : "Vid:"}</span>
              <strong>{videoModelLabel}</strong>
              {videoConfirmed && <CheckIcon size={10} />}
            </button>
          </div>

          <div className="ds-crew-btns">
            <button
              type="button"
              className="ds-step-btn"
              disabled={isBusy || stats.pendingVoice === 0}
              onClick={() => void runVoiceBatch()}
            >
              <AudioIcon size={12} />
              <span>
                {mn ? "1. Дуу хоолой" : "1. Voice"} ({stats.voiced}/{stats.voiceTotal})
              </span>
            </button>

            <button
              type="button"
              className="ds-step-btn"
              disabled={isBusy || stats.pendingKeyframes === 0}
              onClick={() => requestGatedRun("image", { type: "keyframes" })}
            >
              <ImageIcon size={12} />
              <span>
                {mn ? "2. Гол зураг" : "2. Keyframes"} ({stats.keyframes}/{visibleShots.length})
              </span>
            </button>

            {stats.unapproved > 0 && (
              <button
                type="button"
                className="ds-step-btn ds-step-approve"
                disabled={isBusy}
                onClick={() => {
                  for (const sh of visibleShots) {
                    if (sh.keyframeUrl && !sh.keyframeApproved) {
                      updateShot(project.id, sh.id, { keyframeApproved: true });
                    }
                  }
                  pushFeed(
                    "agent",
                    mn
                      ? `${stats.unapproved} гол зургийг баталлаа. Одоо "3. Видео үүсгэх" товчоор хөдөлгөөнт клипүүдээ үүсгэе.`
                      : `Approved ${stats.unapproved} keyframes. Ready to render videos.`,
                  );
                }}
              >
                <CheckIcon size={12} />
                <span>
                  {mn ? `Батлах (${stats.unapproved})` : `Approve (${stats.unapproved})`}
                </span>
              </button>
            )}

            <button
              type="button"
              className="ds-step-btn ds-step-primary"
              disabled={isBusy || stats.approvedReady === 0}
              onClick={() => requestGatedRun("video", { type: "videos" })}
            >
              <VideoIcon size={12} />
              <span>
                {mn ? "3. Видео" : "3. Videos"} ({stats.videos}/{visibleShots.length})
              </span>
            </button>
          </div>

          {/* Live Progress Bar */}
          {progress && (crewStage !== "idle" || progress.warnings.length > 0 || progress.errors.length > 0) && (
            <div className="ds-progress-box">
              <div className="ds-progress-head">
                <span>
                  {crewStage !== "idle"
                    ? `${progress.currentLabel || (mn ? "Ажиллаж байна" : "Running")} (${progress.completed + progress.failed}/${progress.total})`
                    : mn
                      ? `Дууслаа: ${progress.completed}/${progress.total}`
                      : `Done: ${progress.completed}/${progress.total}`}
                </span>
                {crewStage !== "idle" ? (
                  <button
                    type="button"
                    className="ds-stop-btn"
                    onClick={() => abortRef.current?.abort()}
                  >
                    {mn ? "Зогсоох" : "Stop"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ds-ghost-icon"
                    onClick={() => setProgress(null)}
                    aria-label={mn ? "Хаах" : "Dismiss"}
                  >
                    <CloseIcon size={11} />
                  </button>
                )}
              </div>
              {progress.total > 0 && (
                <div className="ds-progress-track">
                  <div
                    className="ds-progress-fill"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(((progress.completed + progress.failed) / progress.total) * 100),
                      )}%`,
                    }}
                  />
                </div>
              )}
              {progress.warnings.slice(0, 2).map((w, i) => (
                <p key={i} className="ds-warn-line">
                  {w}
                </p>
              ))}
              {progress.errors.slice(0, 2).map((e, i) => (
                <p key={i} className="ds-err-line">
                  {e}
                </p>
              ))}
            </div>
          )}

          {/* Inline Model Permission Card */}
          {permissionGate && activeProposal && (
            <div className="ds-perm-box">
              <div className="ds-perm-head">
                <strong>
                  {permissionGate.kind === "image"
                    ? mn
                      ? "Зургийн загвар зөвшөөрөх"
                      : "Approve Image Model"
                    : mn
                      ? "Видео загвар зөвшөөрөх"
                      : "Approve Video Model"}
                </strong>
                <button
                  type="button"
                  className="ds-ghost-icon"
                  onClick={() => setPermissionGate(null)}
                >
                  <CloseIcon size={12} />
                </button>
              </div>
              <p className="ds-perm-sub">
                {mn ? activeProposal.reasonMn : activeProposal.reasonEn}
              </p>
              <div className="ds-perm-list">
                {activeProposal.options.map((opt) => {
                  const est = estimateChapterBatchCostUsd({
                    kind:
                      permissionGate.pendingRun?.type === "elements"
                        ? "elements"
                        : permissionGate.kind === "image"
                          ? "keyframes"
                          : "videos",
                    modelId: opt.modelId,
                    shots: visibleShots,
                    missingElementCount: missingVisualElements.length,
                  });
                  return (
                    <button
                      key={opt.modelId}
                      type="button"
                      className="ds-perm-opt"
                      onClick={() => confirmPermission(opt)}
                    >
                      <div className="ds-perm-opt-top">
                        <strong>{opt.label}</strong>
                        <span>
                          {opt.maxDurationSec ? `${opt.maxDurationSec}${mn ? "с" : "s"} · ` : ""}
                          {formatUsd(opt.estCostUsd)}
                        </span>
                      </div>
                      <span className="ds-perm-opt-desc">
                        {mn ? opt.bestForMn : opt.bestForEn}
                      </span>
                      {permissionGate.pendingRun && est.count > 0 && (
                        <span className="ds-perm-opt-cta">
                          {mn
                            ? `Зөвшөөрч эхлүүлэх (${est.count} · ${formatUsd(est.totalUsd)})`
                            : `Approve & Run (${est.count} · ${formatUsd(est.totalUsd)})`}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Conversation Feed */}
        <div className="ds-feed">
          {feed.map((msg) => (
            <div key={msg.id} className="ds-msg" data-role={msg.role}>
              {msg.shotTitle && <span className="ds-msg-tag">{msg.shotTitle}</span>}
              <p>{msg.text}</p>
            </div>
          ))}
        </div>

        {/* Director Command Input */}
        <div className="ds-composer">
          {selectedShot && (
            <div className="ds-selected-pill">
              <span>
                {mn ? "Засах үзэгдэл:" : "Editing:"} <strong>{selectedShot.title}</strong>
              </span>
              <button
                type="button"
                className="ds-ghost-icon"
                onClick={() => setSelectedShotId(null)}
                aria-label={mn ? "Цуцлах" : "Clear"}
              >
                <CloseIcon size={11} />
              </button>
            </div>
          )}
          <div className="ds-input-row">
            <textarea
              rows={2}
              className="ds-textarea"
              value={agentInput}
              onChange={(e) => setAgentInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleAgentSidebarSend();
                }
              }}
              placeholder={
                selectedShot
                  ? mn
                    ? `"${selectedShot.title}" дээр юу өөрчлөхөө бичнэ үү...`
                    : `Describe what to change in "${selectedShot.title}"...`
                  : mn
                    ? "Найруулагчид чиглэл эсвэл санаагаа бичнэ үү..."
                    : "Give direction to the Director Agent..."
              }
            />
            <button
              type="button"
              className="ds-send-btn"
              disabled={isBusy || !agentInput.trim()}
              onClick={() => void handleAgentSidebarSend()}
              aria-label={mn ? "Илгээх" : "Send"}
            >
              ↑
            </button>
          </div>
        </div>
      </aside>

      {/* CENTER: Clean Dot-Grid Visual Canvas (Matches Image 2) */}
      <section className="ds-center-canvas" aria-label={mn ? "Үзэгдлийн самбар" : "Director Canvas"}>
        <header className="ds-canvas-topbar">
          <div className="ds-canvas-title-group">
            <strong className="ds-project-name">{project.name}</strong>
            <span className="ds-meta-pill">
              {orderedAllShots.length} {mn ? "үзэгдэл" : "clips"} · {formatClock(totalDurationSec)}
            </span>
          </div>

          <div className="ds-canvas-controls">
            <div className="ds-zoom-group">
              <button
                type="button"
                className="ds-zoom-btn"
                onClick={() => setZoom((z) => Math.max(75, z - 15))}
                aria-label={mn ? "Жижигрүүлэх" : "Zoom out"}
              >
                −
              </button>
              <span className="ds-zoom-val">{zoom}%</span>
              <button
                type="button"
                className="ds-zoom-btn"
                onClick={() => setZoom((z) => Math.min(145, z + 15))}
                aria-label={mn ? "Томруулах" : "Zoom in"}
              >
                +
              </button>
            </div>

            <button
              type="button"
              className="ds-assemble-btn"
              disabled={assembling || !canAssemble}
              onClick={() => {
                if (isChapterMode) void onStitchMaster();
                else void onAssembleFinal();
              }}
            >
              {assembling
                ? mn
                  ? "Нэгтгэж байна..."
                  : "Assembling..."
                : mn
                  ? "Эцсийн видео угсрах"
                  : "Assemble Final Video"}
            </button>
          </div>
        </header>

        {/* Chapter Filter Pills (when multi-chapter long video) */}
        {isChapterMode && (
          <div className="ds-chapter-strip">
            <button
              type="button"
              className="ds-ch-pill"
              data-active={chapterFilter === "all"}
              onClick={() => setChapterFilter("all")}
            >
              {mn ? `Бүх бүлэг (${orderedAllShots.length})` : `All Chapters (${orderedAllShots.length})`}
            </button>
            {chapters.map((ch) => {
              const chShots = allShots.filter((s) => s.chapterId === ch.id);
              const status = deriveChapterStatus(ch, allShots);
              return (
                <button
                  key={ch.id}
                  type="button"
                  className="ds-ch-pill"
                  data-active={chapterFilter === ch.id}
                  data-status={status}
                  onClick={() => {
                    setChapterFilter(ch.id);
                    setActiveChapter(project.id, ch.id);
                  }}
                >
                  <span>{ch.title}</span>
                  <em>{chShots.length}</em>
                </button>
              );
            })}
          </div>
        )}

        {/* Main Scrollable Dot-Grid Surface */}
        <div className="ds-dot-stage">
          {/* Final Assembled Video Showcase (No matter how long!) */}
          {finalVideoUrl && (
            <div className="ds-final-showcase">
              <div className="ds-final-head">
                <div>
                  <span className="ds-final-badge">{mn ? "Бэлэн болсон эцсийн видео" : "Final Assembled Video"}</span>
                  <h3>
                    {project.name} · {formatClock(totalDurationSec)}
                  </h3>
                </div>
                <button
                  type="button"
                  className="ds-download-btn"
                  onClick={() => void saveFile(finalVideoUrl, `${project.name || "urlaach"}-master.mp4`)}
                >
                  {mn ? "Татах" : "Download"}
                </button>
              </div>
              <video
                src={finalVideoUrl}
                controls
                playsInline
                className="ds-final-video"
              />
            </div>
          )}

          {/* Empty chapter outline prompt to expand shots */}
          {isChapterMode && visibleShots.length === 0 && activeChapter ? (
            <div className="ds-empty-slate">
              <div className="ds-slate-icon">
                <VideoIcon size={28} />
              </div>
              <h3>{activeChapter.title}</h3>
              {activeChapter.summary && <p>{activeChapter.summary}</p>}
              <button
                type="button"
                className="ds-assemble-btn"
                disabled={expandingChapterId === activeChapter.id}
                onClick={() => void onExpandChapter(activeChapter.id)}
              >
                {expandingChapterId === activeChapter.id
                  ? mn
                    ? "Үзэгдлүүдийг боловсруулж байна..."
                    : "Generating scenes..."
                  : mn
                    ? "Энэ бүлгийн үзэгдлүүдийг үүсгэх"
                    : "Generate Chapter Scenes"}
              </button>
            </div>
          ) : (
            <div
              className="ds-scene-grid"
              style={{
                gridTemplateColumns: `repeat(auto-fill, minmax(${Math.round(
                  (isVertical ? 200 : 270) * (zoom / 100),
                )}px, 1fr))`,
              }}
            >
              {visibleShots.map((shot, idx) => {
                const isSelected = shot.id === selectedShotId;
                const statusLabel = shot.videoUrl
                  ? mn
                    ? "Видео бэлэн"
                    : "Clip ready"
                  : shot.keyframeApproved && shot.keyframeUrl
                    ? mn
                      ? "Батлагдсан"
                      : "Approved"
                    : shot.keyframeUrl
                      ? mn
                        ? "Гол зураг"
                        : "Keyframe"
                      : mn
                        ? "Хүлээгдэж байна"
                        : "Pending";

                const statusKind = shot.videoUrl
                  ? "video"
                  : shot.keyframeApproved && shot.keyframeUrl
                    ? "approved"
                    : shot.keyframeUrl
                      ? "keyframe"
                      : "pending";

                return (
                  <article
                    key={shot.id}
                    className="ds-scene-card"
                    data-selected={isSelected}
                    onClick={() => setSelectedShotId(isSelected ? null : shot.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedShotId(isSelected ? null : shot.id);
                      }
                    }}
                  >
                    <div className="ds-scene-frame" data-vertical={isVertical}>
                      {shot.videoUrl ? (
                        <video
                          src={shot.videoUrl}
                          poster={shot.keyframeUrl}
                          muted
                          loop
                          playsInline
                          onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
                          onMouseLeave={(e) => {
                            e.currentTarget.pause();
                            e.currentTarget.currentTime = 0;
                          }}
                          className="ds-scene-media"
                        />
                      ) : shot.keyframeUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={shot.keyframeUrl}
                          alt={shot.title}
                          className="ds-scene-media"
                        />
                      ) : (
                        <div className="ds-scene-placeholder">
                          <VideoIcon size={26} />
                        </div>
                      )}

                      <div className="ds-scene-badges">
                        <span className="ds-num-badge">{String(idx + 1).padStart(2, "0")}</span>
                        <span className="ds-dur-badge">
                          {shot.duration}
                          {mn ? "с" : "s"}
                        </span>
                        <span className="ds-status-pill" data-kind={statusKind}>
                          {statusLabel}
                        </span>
                      </div>
                    </div>

                    <div className="ds-scene-foot">
                      <strong className="ds-scene-title">{shot.title}</strong>
                      {shot.subtitle && (
                        <p className="ds-scene-sub" title={shot.subtitle}>
                          {shot.subtitle}
                        </p>
                      )}
                      <span className="ds-scene-hint">
                        {mn ? "Дарж сэтгэгдэл бичээд засна" : "Click to comment & edit"}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Per-chapter quick assemble bar when viewing a single chapter with ready videos */}
          {isChapterMode && activeChapter && chapterFilter !== "all" && stats.videos > 0 && (
            <div className="ds-chapter-footer">
              <button
                type="button"
                className="ds-step-btn ds-step-primary"
                disabled={assembling}
                onClick={() => void onAssembleChapter(activeChapter.id)}
              >
                {mn
                  ? `"${activeChapter.title}" бүлгийг нэгтгэх`
                  : `Assemble "${activeChapter.title}"`}
              </button>
            </div>
          )}
        </div>

        {/* Click-to-Comment Floating Inspector Dock for Selected Scene/Clip */}
        {selectedShot && (
          <div className="ds-comment-dock" role="region" aria-label={mn ? "Үзэгдэл засварлах" : "Edit scene"}>
            <div className="ds-comment-head">
              <div className="ds-comment-meta">
                <strong>{selectedShot.title}</strong>
                <span>
                  {selectedShot.duration}
                  {mn ? "с" : "s"}
                </span>
              </div>
              <div className="ds-comment-actions">
                {selectedShot.keyframeUrl && !selectedShot.keyframeApproved && (
                  <button
                    type="button"
                    className="ds-mini-btn ds-mini-white"
                    onClick={() =>
                      updateShot(project.id, selectedShot.id, { keyframeApproved: true })
                    }
                  >
                    <CheckIcon size={11} />
                    <span>{mn ? "Гол зураг батлах" : "Approve Frame"}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="ds-mini-btn"
                  disabled={isBusy}
                  onClick={() =>
                    requestGatedRun("image", { type: "keyframes", shotIds: [selectedShot.id] })
                  }
                >
                  <ImageIcon size={11} />
                  <span>{mn ? "Зураг дахин үүсгэх" : "Re-render Frame"}</span>
                </button>
                <button
                  type="button"
                  className="ds-mini-btn ds-mini-accent"
                  disabled={isBusy || !selectedShot.keyframeApproved || !selectedShot.keyframeUrl}
                  onClick={() =>
                    requestGatedRun("video", { type: "videos", shotIds: [selectedShot.id] })
                  }
                  title={
                    !selectedShot.keyframeApproved
                      ? mn
                        ? "Эхлээд гол зургийг батална уу"
                        : "Approve keyframe first"
                      : undefined
                  }
                >
                  <VideoIcon size={11} />
                  <span>{mn ? "Клип үүсгэх" : "Render Clip"}</span>
                </button>
                <button
                  type="button"
                  className="ds-ghost-icon"
                  onClick={() => setSelectedShotId(null)}
                  aria-label={mn ? "Хаах" : "Close"}
                >
                  <CloseIcon size={13} />
                </button>
              </div>
            </div>

            <div className="ds-comment-form">
              <input
                type="text"
                className="ds-comment-input"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void submitShotComment(selectedShot, commentText);
                  }
                }}
                placeholder={
                  mn
                    ? "Энэ кадрт юу өөрчлөх вэ? Жишээ: гэрлийг дулаан болго, камерыг ойртуул..."
                    : "What should change in this exact frame or clip?"
                }
              />
              <button
                type="button"
                className="ds-assemble-btn"
                disabled={revisingShot || !commentText.trim()}
                onClick={() => void submitShotComment(selectedShot, commentText)}
              >
                {revisingShot
                  ? mn
                    ? "Шинэчилж байна..."
                    : "Updating..."
                  : mn
                    ? "Найруулагч руу илгээх"
                    : "Apply Edit"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* RIGHT SIDEBAR: Shared Co-Working Assets (Дүр, орчин, элементүүд, төслийн сан) */}
      <aside className="ds-right-pane" aria-label={mn ? "Дүр, орчин ба төслийн сан" : "Project Assets"}>
        <div className="ds-right-tabs">
          <button
            type="button"
            className="ds-rtab"
            data-active={rightTab === "elements"}
            onClick={() => setRightTab("elements")}
          >
            {mn ? `Дүр ба орчин (${projectElements.length})` : `Elements (${projectElements.length})`}
          </button>
          <button
            type="button"
            className="ds-rtab"
            data-active={rightTab === "vault"}
            onClick={() => setRightTab("vault")}
          >
            {mn ? `Төслийн сан (${projectRenderedClips.length})` : `Project Clips (${projectRenderedClips.length})`}
          </button>
        </div>

        {rightTab === "elements" ? (
          <div className="ds-right-body">
            <div className="ds-right-actions">
              <button
                type="button"
                className="ds-mini-btn ds-mini-white"
                onClick={() => setAddingEl((v) => !v)}
              >
                + {mn ? "Шинэ дүр, орчин" : "Add Element"}
              </button>
              {missingVisualElements.length > 0 && (
                <button
                  type="button"
                  className="ds-mini-btn ds-mini-accent"
                  disabled={isBusy}
                  onClick={() => requestGatedRun("image", { type: "elements" })}
                >
                  {mn
                    ? `Лавлах зураг (${missingVisualElements.length})`
                    : `Generate Sheets (${missingVisualElements.length})`}
                </button>
              )}
            </div>

            {addingEl && (
              <form className="ds-add-el-form" onSubmit={(e) => void handleAddElement(e)}>
                <select
                  className="ds-select"
                  value={elKind}
                  onChange={(e) => setElKind(e.target.value as ElementKind)}
                >
                  <option value="character">{mn ? "Дүр" : "Character"}</option>
                  <option value="location">{mn ? "Орчин" : "Location"}</option>
                  <option value="prop">{mn ? "Эд зүйлс" : "Prop"}</option>
                  <option value="brand">{mn ? "Брэнд" : "Brand"}</option>
                  <option value="style">{mn ? "Хэв маяг" : "Style"}</option>
                  <option value="narrator">{mn ? "Өгүүлэгч" : "Narrator"}</option>
                </select>
                <input
                  type="text"
                  className="ds-input"
                  value={elName}
                  onChange={(e) => setElName(e.target.value)}
                  placeholder={mn ? "Нэр (ж.нь: Гол баатар)" : "Name"}
                  required
                />
                <textarea
                  rows={2}
                  className="ds-input"
                  value={elDesc}
                  onChange={(e) => setElDesc(e.target.value)}
                  placeholder={mn ? "Гадаад төрх, хувцас, гэрэлтүүлэг..." : "Visual traits, wardrobe..."}
                />
                <label className="ds-upload-lbl">
                  <input
                    type="file"
                    accept={ACCEPT_UPLOAD_ATTR}
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleElementFileUpload(f);
                    }}
                  />
                  <span>
                    {elImage
                      ? mn
                        ? "✓ Лавлах зураг орсон"
                        : "✓ Reference uploaded"
                      : mn
                        ? "Лавлах зураг оруулах"
                        : "Upload reference"}
                  </span>
                </label>
                <div className="ds-add-el-foot">
                  <button type="submit" className="ds-mini-btn ds-mini-accent">
                    {mn ? "Хадгалах" : "Save"}
                  </button>
                  <button
                    type="button"
                    className="ds-mini-btn"
                    onClick={() => setAddingEl(false)}
                  >
                    {mn ? "Болих" : "Cancel"}
                  </button>
                </div>
              </form>
            )}

            {worldLock.styleNote && (
              <div className="ds-style-card">
                <span className="ds-style-lbl">{mn ? "Төслийн нэгдсэн хэв маяг" : "Locked Visual Style"}</span>
                <p>{worldLock.styleNote}</p>
              </div>
            )}

            <div className="ds-el-list">
              {projectElements.length === 0 ? (
                <p className="ds-empty-note">
                  {mn
                    ? "Дүр, орчин, брэндээ энд нэмснээр бүх үзэгдэлд нэгдмэл хэвээр хадгалагдана."
                    : "Add characters, locations, or props here to keep every scene consistent."}
                </p>
              ) : (
                projectElements.map((el) => (
                  <div key={el.id} className="ds-el-card">
                    <div className="ds-el-thumb">
                      {el.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={el.imageUrl} alt={el.name} />
                      ) : (
                        <ImageIcon size={16} />
                      )}
                    </div>
                    <div className="ds-el-info">
                      <div className="ds-el-top">
                        <strong>{el.name}</strong>
                        <span className="ds-el-handle">@{el.handle}</span>
                      </div>
                      {el.description && <p className="ds-el-desc">{el.description}</p>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="ds-right-body">
            <div className="ds-vault-section">
              <span className="ds-vault-lbl">
                {mn ? `Видео клипүүд (${projectRenderedClips.length})` : `Video Clips (${projectRenderedClips.length})`}
              </span>
              {projectRenderedClips.length === 0 ? (
                <p className="ds-empty-note">
                  {mn
                    ? "Энэ төсөлд үүссэн бүх клипүүд энд автоматаар хадгалагдана."
                    : "All rendered clips for this project are saved here automatically."}
                </p>
              ) : (
                <div className="ds-vault-grid">
                  {projectRenderedClips.map((clip, i) => (
                    <div
                      key={clip.id}
                      className="ds-vault-item"
                      onClick={() => setSelectedShotId(clip.id)}
                    >
                      <video src={clip.videoUrl} poster={clip.keyframeUrl} muted playsInline />
                      <div className="ds-vault-meta">
                        <span>
                          {String(i + 1).padStart(2, "0")} · {clip.duration}
                          {mn ? "с" : "s"}
                        </span>
                        <button
                          type="button"
                          className="ds-ghost-icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (clip.videoUrl) {
                              void saveFile(clip.videoUrl, `${project.name}-clip-${i + 1}.mp4`);
                            }
                          }}
                          title={mn ? "Татах" : "Download"}
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="ds-vault-section">
              <span className="ds-vault-lbl">
                {mn ? `Гол зургууд (${projectKeyframes.length})` : `Keyframes (${projectKeyframes.length})`}
              </span>
              <div className="ds-vault-grid">
                {projectKeyframes.map((kf, i) => (
                  <div
                    key={kf.id}
                    className="ds-vault-item"
                    onClick={() => setSelectedShotId(kf.id)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={kf.keyframeUrl} alt={kf.title} />
                    <div className="ds-vault-meta">
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      {kf.keyframeApproved && <CheckIcon size={10} />}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {projectVoices.length > 0 && (
              <div className="ds-vault-section">
                <span className="ds-vault-lbl">
                  {mn ? `Дуу хоолой (${projectVoices.length})` : `Voiceovers (${projectVoices.length})`}
                </span>
                <div className="ds-voice-list">
                  {projectVoices.map((v) => (
                    <div key={v.id} className="ds-voice-row">
                      <span>{v.title}</span>
                      <audio src={v.voiceAudioUrl} controls preload="none" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
