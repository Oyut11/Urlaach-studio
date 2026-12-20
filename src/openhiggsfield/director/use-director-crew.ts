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
import type { ProjectChapter, ProjectWorldLock } from "@/generation/stores/chapters";
import type { CinemaPresets } from "@/generation/stores/cinema";
import type { StudioElement } from "@/generation/stores/elements";
import type { StoryboardShot } from "@/generation/stores/storyboard";

import type { PermissionGate } from "./director-helpers";

export function useDirectorCrew(params: {
  projectId: string;
  projectName: string;
  projectConcept: string;
  projectTargetDuration: number;
  aspectRatio: string;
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

  async function runVoiceBatch(pendingVoiceCount: number) {
    if (crewStage !== "idle" || pendingVoiceCount === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("voice");
    pushFeed(
      "agent",
      mn
        ? `Дуу хоолойн багийг эхлүүллээ (${pendingVoiceCount} үзэгдэл). Ярианы уртад клипийн хугацааг автоматаар тааруулна.`
        : `Starting Voice Crew for ${pendingVoiceCount} shots with automatic duration fit.`,
    );
    try {
      const res = await runBatchVoiceCrew({
        projectId,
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
        aspectRatio,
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
      targetShots = orderedAllShots
        .filter((s) => shotIds.includes(s.id))
        .map((s) => ({
          ...s,
          keyframeUrl: undefined,
          keyframeApproved: false,
          videoUrl: undefined,
        }));
    } else {
      targetShots = visibleShots;
    }
    if (targetShots.length === 0) return;

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setCrewStage("keyframes");
    try {
      const res = await runBatchKeyframesCrew({
        projectId,
        chapter: makeSyntheticChapter(targetShots[0]),
        shots: targetShots,
        elements: projectElements,
        presets,
        worldLock,
        imageModelId: chosenModel,
        aspectRatio,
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
    let targetShots: readonly StoryboardShot[];
    if (shotIds && shotIds.length > 0) {
      for (const sid of shotIds) {
        const s = orderedAllShots.find((x) => x.id === sid);
        if (s?.keyframeApproved && s.keyframeUrl) {
          updateShot(projectId, sid, { videoUrl: undefined });
        }
      }
      targetShots = orderedAllShots
        .filter((s) => shotIds.includes(s.id))
        .map((s) => ({ ...s, videoUrl: undefined }));
    } else {
      targetShots = visibleShots;
    }
    if (targetShots.length === 0) return;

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
        worldLock,
        videoModelId: chosenModel,
        aspectRatio,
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

  const imageModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === imageModelId)?.label ?? imageModelId;
  const videoModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === videoModelId)?.label ?? videoModelId;

  return {
    imageModelId,
    videoModelId,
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
    requestGatedRun,
    confirmPermission,
  };
}
