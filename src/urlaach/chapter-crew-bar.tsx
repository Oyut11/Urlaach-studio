"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildGroundedModelProposal,
  type ModelProposal,
  type ModelProposalOption,
} from "../generation/catalog/agent-models";
import { OPENROUTER_MODELS } from "../generation/catalog/openrouter-models";
import {
  estimateChapterBatchCostUsd,
  runBatchElementSheetsCrew,
  runBatchKeyframesCrew,
  runBatchVideosCrew,
  runBatchVoiceCrew,
  type CrewProgress,
  type CrewStage,
} from "../generation/crew-orchestrator";
import { formatCost } from "../generation/pricing";
import type { ProjectChapter, ProjectWorldLock } from "../generation/stores/chapters";
import { useCinema } from "../generation/stores/cinema";
import { useElements, type StudioElement } from "../generation/stores/elements";
import { useStoryboard, type StoryboardShot } from "../generation/stores/storyboard";
import { useLocale } from "@/i18n";

import { AudioIcon, CheckIcon, CloseIcon, ImageIcon, VideoIcon } from "./icons";

function SparkIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 1.5l1.6 4.4L14 7.5l-4.4 1.6L8 13.5l-1.6-4.4L2 7.5l4.4-1.6L8 1.5z" />
    </svg>
  );
}

function LayersIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 2L14 5.5L8 9L2 5.5L8 2z" />
      <path d="M2 8.5L8 12L14 8.5" />
    </svg>
  );
}

const VISUAL_KINDS = new Set(["character", "location", "prop", "brand"]);

type PermissionModalState = {
  kind: "image" | "video";
  /** Optional action to auto-run right after the user clicks "Зөвшөөрч эхлүүлэх". */
  pendingAction?: "elements" | "keyframes" | "videos";
};

export function ChapterCrewBar(props: {
  projectId: string;
  aspectRatio: string;
  chapter: ProjectChapter;
  shots: StoryboardShot[];
  elements: StudioElement[];
  worldLock: ProjectWorldLock;
  defaultVoiceActorId?: string;
  prevChapterLastFrameUrl?: string;
}) {
  const {
    projectId,
    aspectRatio,
    chapter,
    shots,
    elements,
    worldLock,
    defaultVoiceActorId,
    prevChapterLastFrameUrl,
  } = props;

  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const updateShot = useStoryboard((s) => s.updateShot);
  const updateElement = useElements((s) => s.updateElement);
  const filmSetup = useCinema((s) => s.filmSetup);
  const camera = useCinema((s) => s.camera);
  const colorPalette = useCinema((s) => s.colorPalette);
  const lighting = useCinema((s) => s.lighting);

  const presets = useMemo(
    () => ({ filmSetup, camera, colorPalette, lighting }),
    [filmSetup, camera, colorPalette, lighting],
  );

  // Recommend Seedance 2.5 automatically if any shot exceeds 8s; otherwise Veo 3.1 Lite
  const maxShotDur = useMemo(
    () => shots.reduce((mx, s) => Math.max(mx, s.duration || 6), 6),
    [shots],
  );

  const [imageModelId, setImageModelId] = useState<string>("seedream-5.5");
  const [videoModelId, setVideoModelId] = useState<string>(() =>
    maxShotDur > 8 ? "seedance-2.5" : "veo-3.1-lite",
  );
  const [imageConfirmed, setImageConfirmed] = useState(false);
  const [videoConfirmed, setVideoConfirmed] = useState(false);
  const [permissionModal, setPermissionModal] = useState<PermissionModalState | null>(null);

  const [running, setRunning] = useState<CrewStage>("idle");
  const [progress, setProgress] = useState<CrewProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Abort cleanly if the user switches away or unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const missingElements = useMemo(
    () => elements.filter((el) => VISUAL_KINDS.has(el.kind) && !el.imageUrl),
    [elements],
  );

  const stats = useMemo(() => {
    const withSubtitle = shots.filter((s) => s.subtitle.trim().length > 0);
    const voiced = withSubtitle.filter((s) => Boolean(s.voiceAudioUrl)).length;
    const pendingVoice = withSubtitle.length - voiced;
    const withKeyframe = shots.filter((s) => Boolean(s.keyframeUrl)).length;
    const pendingKeyframes = shots.length - withKeyframe;
    const unapprovedKeyframes = shots.filter(
      (s) => Boolean(s.keyframeUrl) && !s.keyframeApproved,
    ).length;
    const approvedReadyVideos = shots.filter(
      (s) => s.keyframeApproved && Boolean(s.keyframeUrl) && !s.videoUrl,
    ).length;
    const renderedVideos = shots.filter((s) => Boolean(s.videoUrl)).length;

    return {
      totalVoiceNeeded: withSubtitle.length,
      voiced,
      pendingVoice,
      withKeyframe,
      pendingKeyframes,
      unapprovedKeyframes,
      approvedReadyVideos,
      renderedVideos,
    };
  }, [shots]);

  const elementCost = useMemo(
    () =>
      estimateChapterBatchCostUsd({
        kind: "elements",
        modelId: imageModelId,
        missingElementCount: missingElements.length,
      }),
    [imageModelId, missingElements.length],
  );

  const keyframeCost = useMemo(
    () =>
      estimateChapterBatchCostUsd({
        kind: "keyframes",
        modelId: imageModelId,
        shots,
      }),
    [imageModelId, shots],
  );

  const videoCost = useMemo(
    () =>
      estimateChapterBatchCostUsd({
        kind: "videos",
        modelId: videoModelId,
        shots,
      }),
    [videoModelId, shots],
  );

  const imageModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === imageModelId)?.label ?? imageModelId;
  const videoModelLabel =
    OPENROUTER_MODELS.find((m) => m.id === videoModelId)?.label ?? videoModelId;

  const activeProposal: ModelProposal | null = useMemo(() => {
    if (!permissionModal) return null;
    return buildGroundedModelProposal({
      kind: permissionModal.kind,
      targetDurationSec: maxShotDur,
      reasonMn:
        permissionModal.kind === "image"
          ? "Бүлгийн лавлах болон гол зургуудыг бөөнөөр үүсгэхээс өмнө ямар зургийн загвар ашиглахаа сонгож зөвшөөрнө үү."
          : "Батлагдсан гол зургуудыг хөдөлгөөнт видео болгохоос өмнө ямар видео загвар ашиглахаа сонгож зөвшөөрнө үү.",
      reasonEn:
        permissionModal.kind === "image"
          ? "Choose and approve the image model before generating chapter sheets and keyframes."
          : "Choose and approve the video model before rendering approved chapter shots.",
    });
  }, [permissionModal, maxShotDur]);

  function stopCrew() {
    abortRef.current?.abort();
  }

  async function executeVoiceCrew() {
    if (running !== "idle" || stats.pendingVoice === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning("voice");
    try {
      await runBatchVoiceCrew({
        projectId,
        shots,
        videoModelId,
        defaultVoiceActorId,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
    } finally {
      abortRef.current = null;
      setRunning("idle");
    }
  }

  async function executeElementSheetsCrew(chosenImageModelId = imageModelId) {
    if (running !== "idle" || missingElements.length === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning("elements");
    try {
      await runBatchElementSheetsCrew({
        elements: missingElements,
        imageModelId: chosenImageModelId,
        aspectRatio,
        styleNote: worldLock.styleNote,
        updateElement,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
    } finally {
      abortRef.current = null;
      setRunning("idle");
    }
  }

  async function executeKeyframesCrew(chosenImageModelId = imageModelId) {
    if (running !== "idle" || stats.pendingKeyframes === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning("keyframes");
    try {
      await runBatchKeyframesCrew({
        projectId,
        chapter,
        shots,
        elements,
        presets,
        worldLock,
        prevChapterLastFrameUrl,
        imageModelId: chosenImageModelId,
        aspectRatio,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
    } finally {
      abortRef.current = null;
      setRunning("idle");
    }
  }

  async function executeVideosCrew(chosenVideoModelId = videoModelId) {
    if (running !== "idle" || stats.approvedReadyVideos === 0) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunning("videos");
    try {
      await runBatchVideosCrew({
        projectId,
        chapter,
        shots,
        elements,
        presets,
        worldLock,
        videoModelId: chosenVideoModelId,
        aspectRatio,
        updateShot,
        onProgress: setProgress,
        signal: ctrl.signal,
      });
    } finally {
      abortRef.current = null;
      setRunning("idle");
    }
  }

  function handleRequestElements() {
    if (!imageConfirmed) {
      setPermissionModal({ kind: "image", pendingAction: "elements" });
      return;
    }
    void executeElementSheetsCrew();
  }

  function handleRequestKeyframes() {
    if (!imageConfirmed) {
      setPermissionModal({ kind: "image", pendingAction: "keyframes" });
      return;
    }
    void executeKeyframesCrew();
  }

  function handleRequestVideos() {
    if (stats.approvedReadyVideos === 0) return;
    if (!videoConfirmed) {
      setPermissionModal({ kind: "video", pendingAction: "videos" });
      return;
    }
    void executeVideosCrew();
  }

  function handleApproveAllKeyframes() {
    for (const shot of shots) {
      if (shot.keyframeUrl && !shot.keyframeApproved) {
        updateShot(projectId, shot.id, { keyframeApproved: true });
      }
    }
  }

  function handleConfirmModel(option: ModelProposalOption) {
    const modal = permissionModal;
    if (!modal) return;

    if (modal.kind === "image") {
      setImageModelId(option.modelId);
      setImageConfirmed(true);
      setPermissionModal(null);
      if (modal.pendingAction === "elements") {
        void executeElementSheetsCrew(option.modelId);
      } else if (modal.pendingAction === "keyframes") {
        void executeKeyframesCrew(option.modelId);
      }
    } else {
      setVideoModelId(option.modelId);
      setVideoConfirmed(true);
      setPermissionModal(null);
      if (modal.pendingAction === "videos") {
        void executeVideosCrew(option.modelId);
      }
    }
  }

  const stageTitle = (stage: CrewStage) => {
    if (mn) {
      if (stage === "voice") return "Дуу хоолойн баг ажиллаж байна";
      if (stage === "elements") return "Дүр ба орчны лавлах зураг үүсгэж байна";
      if (stage === "keyframes") return "Бүлгийн гол зургуудыг үүсгэж байна";
      if (stage === "videos") return "Батлагдсан видеонуудыг үүсгэж байна";
      return "";
    }
    if (stage === "voice") return "Voice Crew running";
    if (stage === "elements") return "Asset Sheet Crew running";
    if (stage === "keyframes") return "Keyframe Crew running";
    if (stage === "videos") return "Video Crew running";
    return "";
  };

  const isBusy = running !== "idle";

  return (
    <div className="crew-bar-wrap">
      <div className="crew-bar">
        <div className="crew-bar-left">
          <span className="crew-badge">
            <SparkIcon size={12} />
            <span>{mn ? "Бүлгийн баг" : "Chapter Crew"}</span>
          </span>

          <button
            type="button"
            className="crew-model-pill"
            data-confirmed={imageConfirmed}
            disabled={isBusy}
            onClick={() => setPermissionModal({ kind: "image" })}
            title={mn ? "Зургийн загвар сонгох ба зөвшөөрөх" : "Select and approve image model"}
          >
            <span className="crew-pill-k">{mn ? "Зураг:" : "Image:"}</span>
            <span className="crew-pill-v">{imageModelLabel}</span>
            {imageConfirmed && <CheckIcon size={11} />}
          </button>

          <button
            type="button"
            className="crew-model-pill"
            data-confirmed={videoConfirmed}
            disabled={isBusy}
            onClick={() => setPermissionModal({ kind: "video" })}
            title={mn ? "Видео загвар сонгох ба зөвшөөрөх" : "Select and approve video model"}
          >
            <span className="crew-pill-k">{mn ? "Видео:" : "Video:"}</span>
            <span className="crew-pill-v">{videoModelLabel}</span>
            {videoConfirmed && <CheckIcon size={11} />}
          </button>
        </div>

        <div className="crew-bar-actions">
          {/* 1. Batch Voice + Auto-Fit */}
          <button
            type="button"
            className="crew-action-btn"
            disabled={isBusy || stats.pendingVoice === 0}
            onClick={() => void executeVoiceCrew()}
            title={
              mn
                ? "Бүх үзэгдлийн Монгол дуу хоолойг үүсгээд хугацааг автоматаар тааруулна"
                : "Synthesize Mongolian voiceover for all shots and auto-fit durations"
            }
          >
            <AudioIcon size={12} />
            <span>
              {mn ? "1. Дуу хоолой" : "1. Voice Crew"}
              <em className="crew-count">
                {stats.voiced}/{stats.totalVoiceNeeded}
              </em>
            </span>
          </button>

          {/* Optional 2A: Missing Element Reference Sheets */}
          {missingElements.length > 0 && (
            <button
              type="button"
              className="crew-action-btn"
              disabled={isBusy}
              onClick={handleRequestElements}
              title={
                mn
                  ? "Зураггүй дүр ба орчны лавлах зургийг үүсгэнэ"
                  : "Generate missing reference sheets for locked elements"
              }
            >
              <LayersIcon size={12} />
              <span>
                {mn ? "Лавлах зураг" : "Asset Sheets"}
                <em className="crew-count">
                  +{missingElements.length} · {formatCost(elementCost.totalUsd, locale)}
                </em>
              </span>
            </button>
          )}

          {/* 2. Batch Keyframes */}
          <button
            type="button"
            className="crew-action-btn"
            disabled={isBusy || stats.pendingKeyframes === 0}
            onClick={handleRequestKeyframes}
            title={
              mn
                ? "Бүлгийн дутуу гол зургуудыг бөөнөөр үүсгэнэ"
                : "Generate missing chapter keyframes"
            }
          >
            <ImageIcon size={12} />
            <span>
              {mn ? "2. Гол зургууд" : "2. Keyframes"}
              <em className="crew-count">
                {stats.withKeyframe}/{shots.length}
                {keyframeCost.count > 0 ? ` · ${formatCost(keyframeCost.totalUsd, locale)}` : ""}
              </em>
            </span>
          </button>

          {/* Stage 2 -> Stage 3 Approval Helper */}
          {stats.unapprovedKeyframes > 0 && (
            <button
              type="button"
              className="crew-action-btn crew-approve-btn"
              disabled={isBusy}
              onClick={handleApproveAllKeyframes}
              title={
                mn
                  ? "Шалгасан гол зургуудыг баталж видео үүсгэх эрхийг нээнэ"
                  : "Approve reviewed keyframes to unlock video generation"
              }
            >
              <CheckIcon size={12} />
              <span>
                {mn
                  ? `Гол зураг батлах (${stats.unapprovedKeyframes})`
                  : `Approve Keyframes (${stats.unapprovedKeyframes})`}
              </span>
            </button>
          )}

          {/* 3. Batch Approved Videos (Strictly Gated) */}
          <button
            type="button"
            className="crew-action-btn crew-primary-btn"
            disabled={isBusy || stats.approvedReadyVideos === 0}
            onClick={handleRequestVideos}
            title={
              stats.approvedReadyVideos === 0
                ? mn
                  ? "Эхлээд дор хаяж нэг үзэгдлийн гол зургийг батална уу"
                  : "Approve at least one shot keyframe first"
                : mn
                  ? "Зөвхөн батлагдсан гол зургуудаас видео үүсгэнэ"
                  : "Render videos for approved keyframes only"
            }
          >
            <VideoIcon size={12} />
            <span>
              {mn ? "3. Батлагдсан видео" : "3. Approved Videos"}
              <em className="crew-count">
                {stats.renderedVideos}/{shots.length}
                {videoCost.count > 0 ? ` · ${formatCost(videoCost.totalUsd, locale)}` : ""}
              </em>
            </span>
          </button>
        </div>
      </div>

      {/* Inline Model Permission Gate Panel */}
      {permissionModal && activeProposal && (
        <div className="crew-perm-panel" role="dialog" aria-label={mn ? "Загвар сонгох зөвшөөрөл" : "Model Permission"}>
          <div className="crew-perm-head">
            <div>
              <strong className="crew-perm-title">
                {permissionModal.kind === "image"
                  ? mn
                    ? "Зургийн загвар сонгож зөвшөөрнө үү"
                    : "Approve Image Model"
                  : mn
                    ? "Видео загвар сонгож зөвшөөрнө үү"
                    : "Approve Video Model"}
              </strong>
              <p className="crew-perm-desc">
                {mn ? activeProposal.reasonMn : activeProposal.reasonEn}
              </p>
            </div>
            <button
              type="button"
              className="crew-perm-close"
              onClick={() => setPermissionModal(null)}
              aria-label={mn ? "Хаах" : "Close"}
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div className="crew-perm-grid">
            {activeProposal.options.map((opt) => {
              const isSelected =
                permissionModal.kind === "image"
                  ? opt.modelId === imageModelId
                  : opt.modelId === videoModelId;
              const batchCost =
                permissionModal.kind === "image"
                  ? estimateChapterBatchCostUsd({
                      kind: permissionModal.pendingAction === "elements" ? "elements" : "keyframes",
                      modelId: opt.modelId,
                      shots,
                      missingElementCount: missingElements.length,
                    })
                  : estimateChapterBatchCostUsd({
                      kind: "videos",
                      modelId: opt.modelId,
                      shots,
                    });

              return (
                <div
                  key={opt.modelId}
                  className="crew-perm-card"
                  data-selected={isSelected}
                  data-recommended={Boolean(opt.recommended)}
                >
                  <div className="crew-perm-card-top">
                    <span className="crew-perm-name">{opt.label}</span>
                    {opt.recommended && (
                      <span className="crew-perm-rec">{mn ? "Санал болгох" : "Recommended"}</span>
                    )}
                  </div>
                  <p className="crew-perm-blurb">{mn ? opt.bestForMn : opt.bestForEn}</p>
                  <div className="crew-perm-meta">
                    <span>{opt.resolution}</span>
                    {opt.maxDurationSec && (
                      <span>
                        {mn ? `Дээд ${opt.maxDurationSec}с` : `Max ${opt.maxDurationSec}s`}
                      </span>
                    )}
                    <span>
                      {formatCost(opt.estCostUsd, locale)}/{mn ? "ширхэг" : "clip"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="crew-perm-choose"
                    onClick={() => handleConfirmModel(opt)}
                  >
                    {permissionModal.pendingAction
                      ? mn
                        ? `Зөвшөөрч эхлүүлэх (${batchCost.count} · ${formatCost(batchCost.totalUsd, locale)})`
                        : `Approve & Run (${batchCost.count} · ${formatCost(batchCost.totalUsd, locale)})`
                      : mn
                        ? "Энэ загварыг сонгох"
                        : "Select This Model"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Progress / Warnings / Errors Banner */}
      {progress && (
        <div className="crew-progress-strip" data-busy={isBusy}>
          <div className="crew-progress-top">
            <div className="crew-progress-info">
              <strong>
                {isBusy
                  ? stageTitle(running)
                  : progress.cancelled
                    ? mn
                      ? "Зогсоосон (эхэлсэн хүсэлтүүд сервер дээр дуусна)"
                      : "Stopped (already-submitted jobs finish server-side)"
                    : mn
                      ? `Дууслаа: ${progress.completed}/${progress.total} амжилттай`
                      : `Done: ${progress.completed}/${progress.total} completed`}
              </strong>
              {isBusy && progress.currentLabel && (
                <span className="crew-progress-cur">· {progress.currentLabel}</span>
              )}
              {isBusy && (
                <span className="crew-progress-frac">
                  ({progress.completed + progress.failed}/{progress.total})
                </span>
              )}
              {progress.failed > 0 && (
                <span className="crew-progress-fail">
                  · {progress.failed} {mn ? "алдаатай" : "failed"}
                </span>
              )}
            </div>

            {isBusy ? (
              <button type="button" className="crew-stop-btn" onClick={stopCrew}>
                {mn ? "Зогсоох" : "Stop"}
              </button>
            ) : (
              <button
                type="button"
                className="crew-dismiss-btn"
                onClick={() => setProgress(null)}
                aria-label={mn ? "Хаах" : "Dismiss"}
              >
                <CloseIcon size={12} />
              </button>
            )}
          </div>

          {progress.total > 0 && (
            <div className="crew-progress-track">
              <div
                className="crew-progress-fill"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(((progress.completed + progress.failed) / progress.total) * 100),
                  )}%`,
                }}
              />
            </div>
          )}

          {progress.warnings.length > 0 && (
            <ul className="crew-notes crew-warnings">
              {progress.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          {progress.errors.length > 0 && (
            <ul className="crew-notes crew-errors">
              {progress.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
