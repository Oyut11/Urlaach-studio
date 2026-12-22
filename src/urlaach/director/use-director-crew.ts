"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  DEFAULT_TTS_MODEL_ID,
  buildGroundedModelProposal,
  getTTSModel,
  type ModelProposal,
  type ModelProposalOption,
} from "@/generation/catalog/agent-models";
import { OPENROUTER_MODELS } from "@/generation/catalog/openrouter-models";
import {
  runBatchElementSheetsCrew,
  runBatchKeyframesCrew,
  runBatchVideosCrew,
  runBatchVoiceCrew,
  type CrewProgress,
  type CrewStage,
} from "@/generation/crew-orchestrator";
import {
  estimateWholeVideoBudgetUsd,
  formatCost,
} from "@/generation/pricing";
import { useChapters, type ProjectChapter, type ProjectWorldLock } from "@/generation/stores/chapters";
import type { CinemaPresets } from "@/generation/stores/cinema";
import { useElements, type StudioElement } from "@/generation/stores/elements";
import {
  useProjects,
  type LockedVisualStyle,
  type ProjectDynamicRange,
  type ProjectResolution,
} from "@/generation/stores/projects";
import { EMPTY_SHOTS, useStoryboard, type StoryboardShot } from "@/generation/stores/storyboard";

import type { PermissionGate } from "./director-helpers";

export function useDirectorCrew(params: {
  projectId: string;
  projectName: string;
  projectConcept: string;
  projectTargetDuration: number;
  aspectRatio: string;
  resolution: ProjectResolution;
  dynamicRange: ProjectDynamicRange;
  lockedStyle?: LockedVisualStyle;
  mn: boolean;
  chapters: readonly ProjectChapter[];
  activeChapter?: ProjectChapter;
  orderedAllShots: readonly StoryboardShot[];
  visibleShots: readonly StoryboardShot[];
  projectElements: StudioElement[];
  missingVisualElements: readonly StudioElement[];
  presets: CinemaPresets;
  worldLock: ProjectWorldLock;
  updateShot: (projectId: string, shotId: string, patch: Partial<StoryboardShot>) => void;
  updateElement: (id: string, patch: Partial<Omit<StudioElement, "id" | "createdAt">>) => void;
  pushFeed: (role: "agent" | "user", text: string, shotTitle?: string) => void;
}) {
  const {
    projectId,
    projectName,
    projectConcept,
    projectTargetDuration,
    aspectRatio,
    resolution,
    dynamicRange,
    lockedStyle,
    mn,
    chapters,
    activeChapter,
    orderedAllShots,
    visibleShots,
    projectElements,
    missingVisualElements,
    presets,
    worldLock,
    updateShot,
    updateElement,
    pushFeed,
  } = params;

  const maxShotDur = useMemo(
    () => visibleShots.reduce((mx, s) => Math.max(mx, s.duration || 6), 6),
    [visibleShots],
  );

  const [imageModelId, setImageModelId] = useState("seedream-5.5");
  const [videoModelId, setVideoModelId] = useState(() =>
    maxShotDur > 8 ? "seedance-2.5" : "veo-3.1-lite",
  );
  const [ttsOptionId, setTtsOptionId] = useState(DEFAULT_TTS_MODEL_ID);
  const [imageConfirmed, setImageConfirmed] = useState(false);
  const [videoConfirmed, setVideoConfirmed] = useState(false);
  const [ttsConfirmed, setTtsConfirmed] = useState(false);
  const [ttsDisabledByUser, setTtsDisabledByUser] = useState(false);
  const [permissionGate, setPermissionGate] = useState<PermissionGate | null>(null);

  const [crewStage, setCrewStage] = useState<CrewStage>("idle");
  const [progress, setProgress] = useState<CrewProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  const imageConfirmedRef = useRef(imageConfirmed);
  imageConfirmedRef.current = imageConfirmed;
  const imageModelIdRef = useRef(imageModelId);
  imageModelIdRef.current = imageModelId;
  const ttsConfirmedRef = useRef(ttsConfirmed);
  ttsConfirmedRef.current = ttsConfirmed;
  const ttsDisabledByUserRef = useRef(ttsDisabledByUser);
  ttsDisabledByUserRef.current = ttsDisabledByUser;
  const ttsOptionIdRef = useRef(ttsOptionId);
  ttsOptionIdRef.current = ttsOptionId;

  function latestProjectShots(): readonly StoryboardShot[] {
    const storeShots = useStoryboard.getState().shotsByProject[projectId] ?? EMPTY_SHOTS;
    if (visibleShots.length > 0 && visibleShots.length !== storeShots.length) {
      const visibleIds = new Set(visibleShots.map((s) => s.id));
      const filtered = storeShots.filter((s) => visibleIds.has(s.id));
      if (filtered.length > 0) return filtered;
    }
    return storeShots.length > 0 ? storeShots : visibleShots;
  }

  function latestWorldLock(): ProjectWorldLock {
    return useChapters.getState().worldLockByProject[projectId] ?? worldLock;
  }

  function latestLockedStyle(): LockedVisualStyle | undefined {
    const liveProj = useProjects.getState().projects.find((p) => p.id === projectId);
    return liveProj?.lockedStyle ?? lockedStyle;
  }

  function latestMissingElements(): readonly StudioElement[] {
    const wl = latestWorldLock();
    const worldSet = new Set(wl.elementIds);
    const live = useElements
      .getState()
      .elements.filter(
        (el) =>
          (!el.projectId || el.projectId === projectId || worldSet.has(el.id)) &&
          (el.kind === "character" ||
            el.kind === "location" ||
            el.kind === "prop" ||
            el.kind === "brand") &&
          !el.imageUrl,
      );
    return live.length > 0 ? live : missingVisualElements;
  }

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const activeProposal: ModelProposal | null = useMemo(() => {
    if (!permissionGate) return null;
    return buildGroundedModelProposal({
      kind: permissionGate.kind,
      targetDurationSec: maxShotDur,
      reasonMn:
        permissionGate.kind === "tts"
          ? "Яриа (дуу хоолой) үүсгэхээс өмнө аль дуу хоолойн хиймэл оюун ухааны загвар ашиглахаа сонгож зөвшөөрнө үү. Хэрэв дуу хоолой хэрэггүй бол доорх алгасах товчоор үргэлжлүүлж болно."
          : permissionGate.kind === "image"
            ? "Гол зураг болон лавлах зургуудыг үүсгэхээс өмнө ямар зургийн загвар ашиглахаа сонгож зөвшөөрнө үү."
            : "Батлагдсан үзэгдлүүдийг видео болгохоос өмнө ямар видео загвар ашиглахаа сонгож зөвшөөрнө үү.",
      reasonEn:
        permissionGate.kind === "tts"
          ? "Choose and approve which TTS AI model to use before synthesizing speech — or skip TTS if you do not need AI voiceover."
          : permissionGate.kind === "image"
            ? "Approve an image model before rendering keyframes or reference sheets."
            : "Approve a video model before rendering approved clips.",
    });
  }, [permissionGate, maxShotDur]);

  function makeSyntheticChapter(shot?: StoryboardShot): ProjectChapter {
    if (shot?.chapterId) {
      const found = chapters.find((c) => c.id === shot.chapterId);
      if (found) return found;
    }
    return (
      activeChapter ?? {
        id: "single-lane",
        index: 0,
        title: projectName,
        summary: projectConcept || "",
        targetDuration: projectTargetDuration || 60,
        status: "shots_ready",
        continuityFromPrev: false,
      }
    );
  }

  async function runVoiceBatch(
    pendingVoiceCount?: number,
    shotsOverride?: readonly StoryboardShot[],
    chosenTtsOptionId = ttsOptionIdRef.current,
  ) {
    const shotsToRun = shotsOverride ?? latestProjectShots();
    const pending =
      pendingVoiceCount ??
      shotsToRun.filter((s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl).length;
    if (runningRef.current || pending === 0) return false;
    const ttsEntry = getTTSModel(chosenTtsOptionId);
    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("voice");
    pushFeed(
      "agent",
      mn
        ? `Дуу хоолойн дэд агент эхэллээ (${pending} үзэгдэл · ${ttsEntry.label}). Таны сонгосон хугацааны хязгаарт багтаан дуу оруулна.`
        : `Starting Voice Crew for ${pending} shots (${ttsEntry.label}) within your duration budget.`,
    );
    try {
      const res = await runBatchVoiceCrew({
        projectId,
        shots: shotsToRun,
        videoModelId,
        targetDuration: projectTargetDuration,
        defaultVoiceActorId: latestWorldLock().defaultVoiceActorId,
        ttsProvider: ttsEntry.provider,
        ttsModel: ttsEntry.id,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Дуу хоолойн дэд агент дууслаа: ${res.completed} амжилттай${res.failed ? `, ${res.failed} алдаатай` : ""}.`
          : `Voice Crew finished: ${res.completed} completed${res.failed ? `, ${res.failed} failed` : ""}.`,
      );
      return !res.cancelled;
    } finally {
      abortRef.current = null;
      runningRef.current = false;
      setCrewStage("idle");
    }
  }

  async function runElementsBatch(chosenModel = imageModelIdRef.current) {
    const missing = latestMissingElements();
    if (missing.length === 0) return true;
    if (runningRef.current) return false;
    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("elements");
    try {
      const res = await runBatchElementSheetsCrew({
        elements: missing,
        imageModelId: chosenModel,
        aspectRatio,
        resolution,
        dynamicRange,
        styleNote: latestWorldLock().styleNote,
        lockedStyle: latestLockedStyle(),
        updateElement,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Дүр ба орчны лавлах зураг дууслаа (${res.completed}/${res.total}).`
          : `Element reference sheets ready (${res.completed}/${res.total}).`,
      );
      return !res.cancelled;
    } finally {
      abortRef.current = null;
      runningRef.current = false;
      setCrewStage("idle");
    }
  }

  async function runKeyframesBatch(
    chosenModel = imageModelIdRef.current,
    shotIds?: string[],
    shotsOverride?: readonly StoryboardShot[],
  ) {
    if (runningRef.current) return;
    const storeShots = shotsOverride ?? latestProjectShots();
    let targetShots: readonly StoryboardShot[];
    if (shotIds && shotIds.length > 0) {
      // Explicitly revoke prior approval & stale video before re-rendering a targeted frame
      for (const sid of shotIds) {
        updateShot(projectId, sid, {
          keyframeUrl: undefined,
          keyframeApproved: false,
          videoUrl: undefined,
        });
      }
      const allLatest = useStoryboard.getState().shotsByProject[projectId] ?? orderedAllShots;
      targetShots = allLatest
        .filter((s) => shotIds.includes(s.id))
        .map((s) => ({
          ...s,
          keyframeUrl: undefined,
          keyframeApproved: false,
          videoUrl: undefined,
        }));
    } else {
      targetShots = storeShots;
    }
    if (targetShots.length === 0) return;

    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("keyframes");
    const pendingCount = targetShots.filter((s) => !s.keyframeUrl).length;
    if (pendingCount > 0) {
      pushFeed(
        "agent",
        mn
          ? `Гол зургийн дэд агент эхэллээ (${pendingCount} үзэгдэл · ${OPENROUTER_MODELS.find((m) => m.id === chosenModel)?.label ?? chosenModel}).`
          : `Starting Keyframe Crew (${pendingCount} frames · ${OPENROUTER_MODELS.find((m) => m.id === chosenModel)?.label ?? chosenModel}).`,
      );
    }
    try {
      const freshLock = latestWorldLock();
      const worldSet = new Set(freshLock.elementIds);
      const freshElements = useElements
        .getState()
        .elements.filter(
          (el) => !el.projectId || el.projectId === projectId || worldSet.has(el.id),
        );
      const allOrderedLatest = useStoryboard.getState().shotsByProject[projectId] ?? orderedAllShots;
      const clearedIdSet = new Set(shotIds ?? []);
      const allProjectShotsForContinuity = allOrderedLatest.map((s) =>
        clearedIdSet.has(s.id) ? { ...s, keyframeUrl: undefined } : s,
      );
      const res = await runBatchKeyframesCrew({
        projectId,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
        allProjectShots: allProjectShotsForContinuity,
        elements: freshElements.length > 0 ? freshElements : projectElements,
        presets,
        worldLock: freshLock,
        lockedStyle: latestLockedStyle(),
        imageModelId: chosenModel,
        aspectRatio,
        resolution,
        dynamicRange,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Гол зургийн баг дууслаа (${res.completed} зураг${res.failed ? `, ${res.failed} алдаатай` : ""}). Голын самбар дээр шалгаад өөрчлөх кадр байвал дарж сэтгэгдэл бичээрэй, бэлэн бол батална уу.`
          : `Keyframe Crew finished (${res.completed} frames${res.failed ? `, ${res.failed} failed` : ""}). Inspect on the center canvas, click any frame to comment, or approve to render videos.`,
      );
    } finally {
      abortRef.current = null;
      runningRef.current = false;
      setCrewStage("idle");
    }
  }

  /**
   * Shared handoff into Reference Sheets + Keyframes (used by production kickoff,
   * post-TTS approval, and Skip-TTS so the elements -> keyframes tail lives in one place).
   */
  async function proceedToKeyframes(
    shotsOverride?: readonly StoryboardShot[],
    notifyWhenGated = false,
  ) {
    const currentShots = shotsOverride ?? latestProjectShots();
    const keyframePending = currentShots.filter((s) => !s.keyframeUrl).length;
    if (keyframePending === 0) return;

    if (imageConfirmedRef.current) {
      const missingEls = latestMissingElements();
      if (missingEls.length > 0) {
        const elOk = await runElementsBatch(imageModelIdRef.current);
        if (!elOk) return;
      }
      await runKeyframesBatch(imageModelIdRef.current, undefined, currentShots);
    } else {
      setPermissionGate({ kind: "image", pendingRun: { type: "keyframes" } });
      if (notifyWhenGated) {
        pushFeed(
          "agent",
          mn
            ? `${currentShots.length} үзэгдэл самбарт бэлэн боллоо. Дээрх "Зургийн загвар зөвшөөрөх" хэсгээс загвараа сонгомогц Гол зургийн дэд агент шууд зураг үүсгэж эхэлнэ.`
            : `${currentShots.length} scenes are ready on the canvas. Select and approve an image model above to launch the Keyframe subagent immediately.`,
        );
      }
    }
  }

  /**
   * Permission-first post-plan execution kickoff:
   * 1. NEVER auto-runs TTS voiceover without explicit user approval/selection.
   *    - If the user has already approved a TTS model, runs Voice Crew with that exact model.
   *    - If shots have narration text and the user has NOT yet decided on TTS, opens the inline
   *      TTS Model permission gate (offering all 8 studio TTS models or Skip TTS) and
   *      advises the user on both TTS and Background Music options.
   * 2. Only proceeds to Reference Sheets + Keyframes after the user's audio choice (or if no
   *    narration is pending) and an approved image model.
   */
  async function runProductionKickoff(freshShots: readonly StoryboardShot[]) {
    if (freshShots.length === 0) return;

    const budget = estimateWholeVideoBudgetUsd({
      missingElementCount: projectElements.filter((e) => !e.imageUrl).length,
      missingKeyframeCount: freshShots.filter((s) => !s.keyframeUrl).length,
      pendingVideoShots: freshShots.filter((s) => !s.videoUrl),
      imageModelId,
      videoModelId,
      resolution,
    });
    const budgetText = formatCost(budget.totalUsd, mn ? "mn" : "en");
    const budgetLine = mn
      ? ` Төслийн нийт төсвийн тооцоолол: ${budgetText} (дүр/орчин: ${formatCost(budget.elementsUsd, "mn")}, гол зураг: ${formatCost(budget.keyframesUsd, "mn")}, видео: ${formatCost(budget.videosUsd, "mn")}).`
      : ` Estimated full-video budget: ${budgetText} (elements: ${formatCost(budget.elementsUsd, "en")}, keyframes: ${formatCost(budget.keyframesUsd, "en")}, videos: ${formatCost(budget.videosUsd, "en")}).`;

    const voicePending = freshShots.filter(
      (s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl,
    ).length;

    if (voicePending > 0 && !ttsDisabledByUserRef.current) {
      if (ttsConfirmedRef.current) {
        const ok = await runVoiceBatch(voicePending, freshShots, ttsOptionIdRef.current);
        if (!ok) return;
      } else {
        setPermissionGate({ kind: "tts", pendingRun: { type: "voice" } });
        pushFeed(
          "agent",
          mn
            ? `${freshShots.length} үзэгдэл самбарт бэлэн боллоо.${budgetLine} Дуу хоолой үүсгэх эсэх болон дуу хоолойн загвараа дээрээс сонгож зөвшөөрнө үү (Gemini 3.8 Flash, Gemini 3.8 Flash Lite, Gemini 2.5 Pro, GPT Audio Mini, эсвэл ElevenLabs v4 / v3 / Multilingual v2 / Flash v2.5 — хэрэггүй бол алгасаж болно). Мөн дэвсгэр хөгжим нэмэх бол дээд мөрийн "Хөгжим" товчоор эсвэл "+" товчоор өөрийн аудио файлаа оруулаарай.`
            : `${freshShots.length} scenes are ready on the canvas.${budgetLine} Before running voiceover, please approve your TTS AI model above (Gemini 3.8 Flash, Gemini 3.8 Flash Lite, Gemini 2.5 Pro, GPT Audio Mini, or ElevenLabs v4 / v3 / Multilingual v2 / Flash v2.5 — or Skip TTS). For background music, upload your own audio track via the Music button or "+" icon, or keep it without BGM.`,
        );
        return;
      }
    }

    const postVoiceShots = useStoryboard.getState().shotsByProject[projectId] ?? freshShots;
    await proceedToKeyframes(postVoiceShots, true);
  }

  async function runVideosBatch(chosenModel = videoModelId, shotIds?: string[]) {
    if (runningRef.current) return;
    const allLatest = useStoryboard.getState().shotsByProject[projectId] ?? orderedAllShots;
    let targetShots: readonly StoryboardShot[];
    if (shotIds && shotIds.length > 0) {
      for (const sid of shotIds) {
        const s = allLatest.find((x) => x.id === sid);
        if (s?.keyframeApproved && s.keyframeUrl) {
          updateShot(projectId, sid, { videoUrl: undefined });
        }
      }
      targetShots = allLatest
        .filter((s) => shotIds.includes(s.id))
        .map((s) => ({ ...s, videoUrl: undefined }));
    } else {
      targetShots = latestProjectShots();
    }
    if (targetShots.length === 0) return;

    const videoBudget = estimateWholeVideoBudgetUsd({
      missingElementCount: 0,
      missingKeyframeCount: 0,
      pendingVideoShots: targetShots,
      imageModelId,
      videoModelId: chosenModel,
      resolution,
    });
    pushFeed(
      "agent",
      mn
        ? `Видео дэд агент эхэллээ (${targetShots.length} клип · тооцоолсон төсөв: ${formatCost(videoBudget.videosUsd, "mn")}).`
        : `Starting Video Crew (${targetShots.length} clips · estimated budget: ${formatCost(videoBudget.videosUsd, "en")}).`,
    );

    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("videos");
    try {
      const res = await runBatchVideosCrew({
        projectId,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
        elements: projectElements,
        presets,
        worldLock: latestWorldLock(),
        lockedStyle: latestLockedStyle(),
        videoModelId: chosenModel,
        aspectRatio,
        resolution,
        dynamicRange,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
      pushFeed(
        "agent",
        mn
          ? `Видео баг дууслаа: ${res.completed} клип төслийн санд хадгалагдлаа. Бүх клип бэлэн бол дээд хэсгийн "Эцсийн видеог нэгтгэх" товчоор бүрэн видеогоо нэгтгээрэй.`
          : `Video Crew finished: ${res.completed} clips saved to this project. Click Assemble Final Video when ready.`,
      );
    } finally {
      abortRef.current = null;
      runningRef.current = false;
      setCrewStage("idle");
    }
  }

  function requestGatedRun(
    kind: "image" | "video" | "tts",
    pendingRun: NonNullable<PermissionGate["pendingRun"]>,
  ) {
    if (kind === "tts" && !ttsConfirmed) {
      setPermissionGate({ kind: "tts", pendingRun });
      return;
    }
    if (kind === "image" && !imageConfirmed) {
      setPermissionGate({ kind: "image", pendingRun });
      return;
    }
    if (kind === "video" && !videoConfirmed) {
      setPermissionGate({ kind: "video", pendingRun });
      return;
    }
    if (pendingRun.type === "voice") void runVoiceBatch(undefined, undefined, ttsOptionId);
    else if (pendingRun.type === "elements") void runElementsBatch();
    else if (pendingRun.type === "keyframes") void runKeyframesBatch(imageModelId, pendingRun.shotIds);
    else if (pendingRun.type === "videos") void runVideosBatch(videoModelId, pendingRun.shotIds);
  }

  function confirmPermission(opt: ModelProposalOption) {
    const gate = permissionGate;
    if (!gate) return;
    setPermissionGate(null);
    if (gate.kind === "tts") {
      setTtsOptionId(opt.modelId);
      setTtsConfirmed(true);
      setTtsDisabledByUser(false);
      ttsOptionIdRef.current = opt.modelId;
      ttsConfirmedRef.current = true;
      ttsDisabledByUserRef.current = false;
      if (gate.pendingRun?.type === "voice") {
        void (async () => {
          const ok = await runVoiceBatch(undefined, undefined, opt.modelId);
          if (!ok) return;
          await proceedToKeyframes(latestProjectShots(), false);
        })();
      }
    } else if (gate.kind === "image") {
      setImageModelId(opt.modelId);
      setImageConfirmed(true);
      if (gate.pendingRun?.type === "elements") {
        void runElementsBatch(opt.modelId);
      } else if (gate.pendingRun?.type === "keyframes") {
        const shotIds = gate.pendingRun.shotIds;
        void (async () => {
          if (!shotIds && latestMissingElements().length > 0) {
            const ok = await runElementsBatch(opt.modelId);
            if (!ok) return;
          }
          await runKeyframesBatch(opt.modelId, shotIds);
        })();
      }
    } else {
      setVideoModelId(opt.modelId);
      setVideoConfirmed(true);
      if (gate.pendingRun?.type === "videos") {
        void runVideosBatch(opt.modelId, gate.pendingRun.shotIds);
      }
    }
  }

  function skipTtsPermission() {
    const gate = permissionGate;
    setPermissionGate(null);
    setTtsDisabledByUser(true);
    setTtsConfirmed(false);
    ttsDisabledByUserRef.current = true;
    ttsConfirmedRef.current = false;
    pushFeed(
      "agent",
      mn
        ? "Ойлголоо — дуу хоолой (TTS) үүсгэхгүйгээр үргэлжлүүлнэ. Хүсвэл дараа нь дээд мөрөөс дуу хоолойгоо сонгож нэмж болно."
        : "Understood — continuing without AI voiceover (TTS). You can enable TTS anytime from the Studio Options bar.",
    );
    if (gate?.pendingRun?.type === "voice") {
      void proceedToKeyframes(latestProjectShots(), false);
    }
  }

  const imageModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === imageModelId)?.label ?? imageModelId;
  const videoModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === videoModelId)?.label ?? videoModelId;
  const ttsModelLabel = ttsDisabledByUser
    ? mn
      ? "Алгассан"
      : "Skipped"
    : getTTSModel(ttsOptionId).label;

  function selectVideoModel(modelId: string) {
    setVideoModelId(modelId);
    setVideoConfirmed(false);
  }

  return {
    imageModelId,
    videoModelId,
    ttsOptionId,
    selectVideoModel,
    imageModelLabel,
    videoModelLabel,
    ttsModelLabel,
    imageConfirmed,
    videoConfirmed,
    ttsConfirmed,
    ttsDisabledByUser,
    permissionGate,
    setPermissionGate,
    activeProposal,
    crewStage,
    progress,
    setProgress,
    stopCrew: () => abortRef.current?.abort(),
    runVoiceBatch,
    runProductionKickoff,
    requestGatedRun,
    confirmPermission,
    skipTtsPermission,
  };
}
