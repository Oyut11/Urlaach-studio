"use client";

import { useEffect, useRef } from "react";

import type { ModelProposal, ModelProposalOption } from "@/generation/catalog/agent-models";
import { estimateChapterBatchCostUsd } from "@/generation/crew-orchestrator";
import { formatUsd } from "@/generation/pricing";
import type {
  LockedVisualStyle,
  ProjectAspectRatio,
  ProjectDynamicRange,
  ProjectResolution,
} from "@/generation/stores/projects";
import type { StoryboardShot } from "@/generation/stores/storyboard";

import { CheckIcon, CloseIcon } from "../icons";
import type { PermissionGate } from "./director-helpers";
import { DirectorRenderOptionsButton } from "./director-render-options";

const DURATION_PRESETS = [
  { sec: 5, mn: "5с", en: "5s" },
  { sec: 8, mn: "8с", en: "8s" },
  { sec: 10, mn: "10с", en: "10s" },
  { sec: 15, mn: "15с", en: "15s" },
  { sec: 30, mn: "30с", en: "30s" },
  { sec: 60, mn: "1 мин", en: "1 min" },
  { sec: 180, mn: "3 мин", en: "3 min" },
  { sec: 300, mn: "5 мин", en: "5 min" },
  { sec: 600, mn: "10 мин", en: "10 min" },
] as const;

export function DirectorOptionsBar(props: {
  mn: boolean;
  isBusy: boolean;
  targetDuration: number;
  onTargetDurationChange: (sec: number) => void;
  resolution: ProjectResolution;
  dynamicRange: ProjectDynamicRange;
  clipDuration: number;
  aspectRatio: string;
  videoModelId: string;
  onResolutionChange: (res: ProjectResolution) => void;
  onDynamicRangeChange: (dr: ProjectDynamicRange) => void;
  onClipDurationChange: (sec: number) => void;
  onAspectRatioChange: (ratio: ProjectAspectRatio) => void;
  onSwitchVideoModel: (modelId: string) => void;
  lockedStyle?: LockedVisualStyle;
  onClearLockedStyle?: () => void;
  imageModelLabel: string;
  videoModelLabel: string;
  ttsModelLabel: string;
  imageConfirmed: boolean;
  videoConfirmed: boolean;
  ttsConfirmed: boolean;
  ttsDisabledByUser: boolean;
  hasBgm: boolean;
  onUploadBgm: (file: File) => void;
  onClearBgm: () => void;
  permissionGate: PermissionGate | null;
  activeProposal: ModelProposal | null;
  onOpenPermission: (gate: PermissionGate | null) => void;
  onConfirmPermission: (opt: ModelProposalOption) => void;
  onSkipTts: () => void;
  visibleShots: readonly StoryboardShot[];
  missingElementCount: number;
}) {
  const {
    mn,
    isBusy,
    targetDuration,
    onTargetDurationChange,
    resolution,
    dynamicRange,
    clipDuration,
    aspectRatio,
    videoModelId,
    onResolutionChange,
    onDynamicRangeChange,
    onClipDurationChange,
    onAspectRatioChange,
    onSwitchVideoModel,
    lockedStyle,
    onClearLockedStyle,
    imageModelLabel,
    videoModelLabel,
    ttsModelLabel,
    imageConfirmed,
    videoConfirmed,
    ttsConfirmed,
    ttsDisabledByUser,
    hasBgm,
    onUploadBgm,
    onClearBgm,
    permissionGate,
    activeProposal,
    onOpenPermission,
    onConfirmPermission,
    onSkipTts,
    visibleShots,
    missingElementCount,
  } = props;

  const barRef = useRef<HTMLDivElement>(null);
  const bgmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!permissionGate) return;
    function onPointerDown(e: MouseEvent) {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        onOpenPermission(null);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onOpenPermission(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [permissionGate, onOpenPermission]);

  return (
    <div
      ref={barRef}
      className="ds-options-bar"
      role="region"
      aria-label={mn ? "Урлангийн тохиргоо" : "Studio Options"}
    >
      <div className="ds-options-bar-left">
        <span className="ds-options-bar-label">
          {mn ? "Урлангийн тохиргоо" : "Studio Options"}
        </span>

        <button
          type="button"
          className="ds-model-chip ds-options-chip"
          data-confirmed={imageConfirmed}
          data-active={permissionGate?.kind === "image"}
          disabled={isBusy}
          onClick={() =>
            onOpenPermission(permissionGate?.kind === "image" ? null : { kind: "image" })
          }
        >
          <span>{mn ? "Зураг:" : "Img:"}</span>
          <strong>{imageModelLabel}</strong>
          {imageConfirmed && <CheckIcon size={10} />}
        </button>

        <button
          type="button"
          className="ds-model-chip ds-options-chip"
          data-confirmed={videoConfirmed}
          data-active={permissionGate?.kind === "video"}
          disabled={isBusy}
          onClick={() =>
            onOpenPermission(permissionGate?.kind === "video" ? null : { kind: "video" })
          }
        >
          <span>{mn ? "Видео:" : "Vid:"}</span>
          <strong>{videoModelLabel}</strong>
          {videoConfirmed && <CheckIcon size={10} />}
        </button>

        <button
          type="button"
          className="ds-model-chip ds-options-chip"
          data-confirmed={ttsConfirmed}
          data-active={permissionGate?.kind === "tts"}
          disabled={isBusy}
          onClick={() =>
            onOpenPermission(permissionGate?.kind === "tts" ? null : { kind: "tts" })
          }
          title={
            mn
              ? "Бичвэрийг ярианд хувиргах (TTS) загвар сонгох эсвэл алгасах"
              : "Choose TTS voiceover AI model or skip voiceover"
          }
        >
          <span>{mn ? "Дуу хоолой:" : "TTS:"}</span>
          <strong>{ttsModelLabel}</strong>
          {ttsConfirmed && !ttsDisabledByUser && <CheckIcon size={10} />}
        </button>

        <input
          ref={bgmInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadBgm(f);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className="ds-model-chip ds-options-chip"
          data-confirmed={hasBgm}
          disabled={isBusy}
          onClick={() => {
            if (hasBgm) onClearBgm();
            else bgmInputRef.current?.click();
          }}
          title={
            hasBgm
              ? mn
                ? "Дэвсгэр хөгжим хавсаргасан байна — дарвал арилгана"
                : "Background music attached — click to remove"
              : mn
                ? "Өөрийн дэвсгэр хөгжим (MP3/WAV) оруулах"
                : "Upload your own background music (MP3/WAV)"
          }
        >
          <span>{mn ? "Хөгжим:" : "BGM:"}</span>
          <strong>{hasBgm ? (mn ? "Нэмсэн" : "Added") : mn ? "Оруулах" : "Upload"}</strong>
          {hasBgm && <CheckIcon size={10} />}
        </button>

        <span className="ds-options-divider" aria-hidden="true" />

        <DirectorRenderOptionsButton
          mn={mn}
          resolution={resolution}
          dynamicRange={dynamicRange}
          clipDuration={clipDuration}
          aspectRatio={aspectRatio}
          sceneCount={visibleShots.length || 1}
          videoModelId={videoModelId}
          disabled={isBusy}
          direction="down"
          align="left"
          fullWidth={false}
          onChangeResolution={onResolutionChange}
          onChangeDynamicRange={onDynamicRangeChange}
          onChangeClipDuration={onClipDurationChange}
          onChangeAspectRatio={onAspectRatioChange}
          onSwitchVideoModel={onSwitchVideoModel}
        />

        {lockedStyle && (
          <div
            className="ds-locked-style-pill ds-options-style-pill"
            title={
              mn
                ? `Сонгосон хэв маяг (бүх дэд агентад өөрчлөлгүй дамжуулна): ${lockedStyle.titleEn} — ${lockedStyle.directive}`
                : `Selected visual style (passed verbatim to all subagents): ${lockedStyle.titleEn} — ${lockedStyle.directive}`
            }
          >
            <span className="ds-locked-style-badge">
              {mn ? "Сонгосон хэв маяг" : "Selected Style"}
            </span>
            <strong className="ds-locked-style-name">
              {mn ? lockedStyle.titleMn || lockedStyle.titleEn : lockedStyle.titleEn}
            </strong>
            {onClearLockedStyle && !isBusy && (
              <button
                type="button"
                className="ds-ghost-icon"
                onClick={onClearLockedStyle}
                aria-label={mn ? "Сонгосон хэв маягийг арилгах" : "Clear selected visual style"}
              >
                <CloseIcon size={10} />
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className="ds-options-bar-right"
        role="group"
        aria-label={mn ? "Нийт үргэлжлэх хугацаа" : "Total duration"}
      >
        <span className="ds-dur-lbl">{mn ? "Нийт үргэлжлэх хугацаа:" : "Total Duration:"}</span>
        <div className="ds-options-dur-pills">
          {DURATION_PRESETS.map((opt) => (
            <button
              key={opt.sec}
              type="button"
              className="ds-dur-pill ds-options-dur-pill"
              data-active={targetDuration === opt.sec}
              disabled={isBusy}
              onClick={() => onTargetDurationChange(opt.sec)}
            >
              {mn ? opt.mn : opt.en}
            </button>
          ))}
        </div>
      </div>

      {/* Anchored Model Permission Popover */}
      {permissionGate && activeProposal && (
        <div
          className="ds-perm-box ds-options-perm-popover"
          role="dialog"
          aria-label={
            permissionGate.kind === "tts"
              ? mn
                ? "Дуу хоолойн загвар зөвшөөрөх"
                : "Approve TTS Model"
              : permissionGate.kind === "image"
                ? mn
                  ? "Зургийн загвар зөвшөөрөх"
                  : "Approve Image Model"
                : mn
                  ? "Видео загвар зөвшөөрөх"
                  : "Approve Video Model"
          }
        >
          <div className="ds-perm-head">
            <strong>
              {permissionGate.kind === "tts"
                ? mn
                  ? "Дуу хоолойн загвар (TTS) зөвшөөрөх"
                  : "Approve TTS AI Model"
                : permissionGate.kind === "image"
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
              onClick={() => onOpenPermission(null)}
              aria-label={mn ? "Хаах" : "Close"}
            >
              <CloseIcon size={12} />
            </button>
          </div>
          <p className="ds-perm-sub">
            {mn ? activeProposal.reasonMn : activeProposal.reasonEn}
          </p>
          <div className="ds-perm-list">
            {activeProposal.options.map((opt) => {
              const isTts = permissionGate.kind === "tts";
              const pendingVoiceCount = isTts
                ? visibleShots.filter((s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl).length
                : 0;
              const est = isTts
                ? {
                    count: pendingVoiceCount,
                    totalUsd: Math.round(opt.estCostUsd * pendingVoiceCount * 1000) / 1000,
                  }
                : estimateChapterBatchCostUsd({
                    kind:
                      permissionGate.pendingRun?.type === "elements"
                        ? "elements"
                        : permissionGate.kind === "image"
                          ? "keyframes"
                          : "videos",
                    modelId: opt.modelId,
                    shots: visibleShots,
                    missingElementCount,
                    resolution,
                  });
              return (
                <button
                  key={opt.modelId}
                  type="button"
                  className="ds-perm-opt"
                  onClick={() => onConfirmPermission(opt)}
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
            {permissionGate.kind === "tts" && (
              <button
                type="button"
                className="ds-perm-opt"
                onClick={onSkipTts}
              >
                <div className="ds-perm-opt-top">
                  <strong>
                    {mn ? "Дуу хоолой үүсгэхгүй (Алгасах)" : "Skip TTS (No AI Voiceover)"}
                  </strong>
                  <span>$0.00</span>
                </div>
                <span className="ds-perm-opt-desc">
                  {mn
                    ? "Ярианы дуу оруулалтгүйгээр эсвэл өөрийн дуу хоолойгоор үргэлжлүүлэх бол үүнийг сонгоно уу."
                    : "Continue without synthesizing AI speech — ideal for visual-only videos or your own narration."}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
