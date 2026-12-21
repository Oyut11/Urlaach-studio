"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildGroundedModelProposal,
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
  const [imageConfirmed, setImageConfirmed] = useState(false);
  const [videoConfirmed, setVideoConfirmed] = useState(false);
  const [permissionGate, setPermissionGate] = useState<PermissionGate | null>(null);

  const [crewStage, setCrewStage] = useState<CrewStage>("idle");
  const [progress, setProgress] = useState<CrewProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  const imageConfirmedRef = useRef(imageConfirmed);
  imageConfirmedRef.current = imageConfirmed;
  const imageModelIdRef = useRef(imageModelId);
  imageModelIdRef.current = imageModelId;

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
        permissionGate.kind === "image"
          ? "Гол зураг болон лавлах зургуудыг үүсгэхээс өмнө ямар зургийн загвар ашиглахаа сонгож зөвшөөрнө үү."
          : "Батлагдсан үзэгдлүүдийг видео болгохоос өмнө ямар видео загвар ашиглахаа сонгож зөвшөөрнө үү.",
      reasonEn:
        permissionGate.kind === "image"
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
  ) {
    const shotsToRun = shotsOverride ?? latestProjectShots();
    const pending =
      pendingVoiceCount ??
      shotsToRun.filter((s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl).length;
    if (runningRef.current || pending === 0) return false;
    runningRef.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("voice");
    pushFeed(
      "agent",
      mn
        ? `Дуу хоолойн дэд агент эхэллээ (${pending} үзэгдэл). Ярианы уртад клипийн хугацааг автоматаар тааруулна.`
        : `Starting Voice Crew for ${pending} shots with automatic duration fit.`,
    );
    try {
      const res = await runBatchVoiceCrew({
        projectId,
        shots: shotsToRun,
        videoModelId,
        defaultVoiceActorId: worldLock.defaultVoiceActorId,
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
      const res = await runBatchKeyframesCrew({
        projectId,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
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
   * Automatic post-plan execution kickoff:
   * 1. Runs Voice Crew subagent immediately if shots have narration text (auto-fits duration).
   * 2. If the user already confirmed an image model, automatically starts Reference Sheets +
   *    Keyframe Crew subagents right away.
   * 3. Otherwise opens the inline Image Model approval gate with `pendingRun: keyframes` so
   *    one click launches image generation. (Video generation always waits for explicit core-image approval.)
   */
  async function runProductionKickoff(freshShots: readonly StoryboardShot[]) {
    if (freshShots.length === 0) return;

    const voicePending = freshShots.filter(
      (s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl,
    ).length;

    if (voicePending > 0) {
      const ok = await runVoiceBatch(voicePending, freshShots);
      if (!ok) return;
    }

    // Read fresh store shots after voice duration-fitting
    const postVoiceShots = useStoryboard.getState().shotsByProject[projectId] ?? freshShots;
    const keyframePending = postVoiceShots.filter((s) => !s.keyframeUrl).length;
    if (keyframePending === 0) return;

    if (imageConfirmedRef.current) {
      const missingEls = latestMissingElements();
      if (missingEls.length > 0) {
        const elOk = await runElementsBatch(imageModelIdRef.current);
        if (!elOk) return;
      }
      await runKeyframesBatch(imageModelIdRef.current, undefined, postVoiceShots);
    } else {
      setPermissionGate({ kind: "image", pendingRun: { type: "keyframes" } });
      pushFeed(
        "agent",
        mn
          ? `${postVoiceShots.length} үзэгдэл самбарт бэлэн боллоо. Дээрх "Зургийн загвар зөвшөөрөх" хэсгээс загвараа сонгомогц Гол зургийн дэд агент шууд зураг үүсгэж эхэлнэ.`
          : `${postVoiceShots.length} scenes are ready on the canvas. Select and approve an image model above to launch the Keyframe subagent immediately.`,
      );
    }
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

  const imageModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === imageModelId)?.label ?? imageModelId;
  const videoModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === videoModelId)?.label ?? videoModelId;

  function selectVideoModel(modelId: string) {
    setVideoModelId(modelId);
    setVideoConfirmed(false);
  }

  return {
    imageModelId,
    videoModelId,
    selectVideoModel,
    imageModelLabel,
    videoModelLabel,
    imageConfirmed,
    videoConfirmed,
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
  };
}
