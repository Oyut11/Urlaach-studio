"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { OPENROUTER_MODELS } from "@/generation/catalog/openrouter-models";
import type {
  ProjectAspectRatio,
  ProjectDynamicRange,
  ProjectResolution,
} from "@/generation/stores/projects";

import { CaretDownIcon, CloseIcon, SlidersIcon } from "../icons";

const RESOLUTIONS: ReadonlyArray<{
  value: ProjectResolution;
  label: string;
  subEn: string;
  subMn: string;
}> = [
  { value: "720p", label: "720p", subEn: "Fast HD", subMn: "Хурдан" },
  { value: "1080p", label: "1080p", subEn: "Full HD", subMn: "Бүрэн HD" },
  { value: "4K", label: "4K", subEn: "Cinema", subMn: "Кино 4K" },
];

const DYNAMIC_RANGES: ReadonlyArray<{
  value: ProjectDynamicRange;
  labelEn: string;
  labelMn: string;
}> = [
  { value: "standard", labelEn: "Standard", labelMn: "Стандарт" },
  { value: "hdr", labelEn: "HDR", labelMn: "HDR" },
  { value: "dolby_vision", labelEn: "Dolby Vision", labelMn: "Dolby Vision" },
];

const DURATION_MIN = 3;
const DURATION_MAX = 30;
const DURATION_TICKS = [3, 5, 10, 15, 20, 25, 30] as const;

const RATIOS: ReadonlyArray<{
  value: ProjectAspectRatio;
  labelEn: string;
  labelMn: string;
  w: number;
  h: number;
  isAuto?: boolean;
}> = [
  { value: "auto", labelEn: "Auto", labelMn: "Авто", w: 14, h: 14, isAuto: true },
  { value: "21:9", labelEn: "21:9", labelMn: "21:9", w: 17, h: 8 },
  { value: "16:9", labelEn: "16:9", labelMn: "16:9", w: 16, h: 10 },
  { value: "4:3", labelEn: "4:3", labelMn: "4:3", w: 14, h: 11 },
  { value: "1:1", labelEn: "1:1", labelMn: "1:1", w: 13, h: 13 },
  { value: "3:4", labelEn: "3:4", labelMn: "3:4", w: 11, h: 14 },
  { value: "9:16", labelEn: "9:16", labelMn: "9:16", w: 9, h: 15 },
];

function RatioGlyph({
  w,
  h,
  isAuto,
}: {
  w: number;
  h: number;
  isAuto?: boolean;
}) {
  if (isAuto) {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2" y="2" width="12" height="12" rx="2.6" />
        <path d="M5 6.8V5h1.8M11 9.2V11H9.2" />
      </svg>
    );
  }
  const x = (18 - w) / 2;
  const y = (16 - h) / 2;
  return (
    <svg
      width="18"
      height="16"
      viewBox="0 0 18 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <rect x={x} y={y} width={w} height={h} rx="2" />
    </svg>
  );
}

function DolbyMark() {
  return (
    <svg
      width="13"
      height="9"
      viewBox="0 0 18 12"
      fill="currentColor"
      aria-hidden="true"
      className="ds-opt-dolby-mark"
    >
      <path d="M1 1.5h3.2C6.9 1.5 8.5 3.4 8.5 6s-1.6 4.5-4.3 4.5H1V1.5Zm16 0h-3.2C11.1 1.5 9.5 3.4 9.5 6s1.6 4.5 4.3 4.5H17V1.5Z" />
    </svg>
  );
}

function clampDuration(val: number): number {
  if (!Number.isFinite(val)) return 5;
  return Math.max(DURATION_MIN, Math.min(DURATION_MAX, Math.round(val)));
}

type PopoverCoords = {
  top: number;
  left: number;
  width: number;
};

export function DirectorRenderOptionsButton(props: {
  mn: boolean;
  resolution: ProjectResolution;
  dynamicRange: ProjectDynamicRange;
  clipDuration: number;
  aspectRatio: string;
  sceneCount?: number;
  videoModelId?: string;
  disabled?: boolean;
  direction?: "down" | "up";
  align?: "left" | "right";
  fullWidth?: boolean;
  onChangeResolution: (res: ProjectResolution) => void;
  onChangeDynamicRange: (dr: ProjectDynamicRange) => void;
  onChangeClipDuration: (sec: number) => void;
  onChangeAspectRatio: (ratio: ProjectAspectRatio) => void;
  onSwitchVideoModel?: (modelId: string) => void;
}) {
  const {
    mn,
    resolution,
    dynamicRange,
    clipDuration,
    aspectRatio,
    sceneCount = 1,
    videoModelId,
    disabled = false,
    direction = "down",
    align = "right",
    fullWidth = false,
    onChangeResolution,
    onChangeDynamicRange,
    onChangeClipDuration,
    onChangeAspectRatio,
    onSwitchVideoModel,
  } = props;

  const [open, setOpen] = useState(false);
  const [drTipOpen, setDrTipOpen] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const safeDuration = clampDuration(clipDuration);
  const activeRatio: ProjectAspectRatio = useMemo(() => {
    const found = RATIOS.find((r) => r.value === aspectRatio);
    return found ? found.value : "16:9";
  }, [aspectRatio]);

  const activeVideoModel = useMemo(
    () =>
      videoModelId
        ? OPENROUTER_MODELS.find((m) => m.id === videoModelId && m.surface === "video")
        : undefined,
    [videoModelId],
  );

  const modelMaxDur =
    activeVideoModel?.settings.duration?.type === "range"
      ? activeVideoModel.settings.duration.max
      : null;

  const modelResValues =
    activeVideoModel?.settings.resolution?.type === "enum"
      ? activeVideoModel.settings.resolution.values
      : null;

  const resUnsupportedByModel =
    Boolean(modelResValues) && !modelResValues!.includes(resolution);

  const durExceedsModel = modelMaxDur !== null && safeDuration > modelMaxDur;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const margin = 12;
    const popWidth = Math.min(392, window.innerWidth - margin * 2);
    const popHeight = popoverRef.current?.offsetHeight || 390;

    let left = align === "right" ? rect.right - popWidth : rect.left;
    left = Math.max(margin, Math.min(window.innerWidth - popWidth - margin, left));

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const preferUp = direction === "up" || (spaceBelow < popHeight && spaceAbove > spaceBelow);

    let top = preferUp ? rect.top - popHeight - 8 : rect.bottom + 8;
    top = Math.max(margin, Math.min(window.innerHeight - popHeight - margin, top));

    setCoords({ top, left, width: popWidth });
  }, [align, direction]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, drTipOpen, durExceedsModel, updatePosition]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setDrTipOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setDrTipOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const sliderPct = ((safeDuration - DURATION_MIN) / (DURATION_MAX - DURATION_MIN)) * 100;
  const ratioSummary =
    activeRatio === "auto" ? (mn ? "Авто" : "Auto") : activeRatio;
  const countDisplay = Math.max(1, sceneCount);
  const drShort =
    dynamicRange === "hdr"
      ? "HDR"
      : dynamicRange === "dolby_vision"
        ? "DV"
        : null;

  const popoverNode =
    open && typeof document !== "undefined"
      ? createPortal(
          <div className="ohf ds-opt-portal-root">
            <div
              ref={popoverRef}
              className="ds-opt-popover"
              style={
                coords
                  ? {
                      top: coords.top,
                      left: coords.left,
                      width: coords.width,
                    }
                  : { visibility: "hidden", top: 0, left: 0 }
              }
              role="dialog"
              aria-label={mn ? "Гаралтын тохиргоо" : "Render settings"}
            >
              {/* Urlaach Studio Popover Header */}
              <div className="ds-opt-head">
                <div className="ds-opt-head-title">
                  <span className="ds-opt-head-dot" aria-hidden="true" />
                  <strong>{mn ? "Гаралтын тохиргоо" : "Render Settings"}</strong>
                </div>
                <div className="ds-opt-head-right">
                  <span className="ds-opt-live-chip">
                    {resolution} · {safeDuration}
                    {mn ? "с" : "s"} · {ratioSummary}
                  </span>
                  <button
                    type="button"
                    className="ds-opt-close"
                    aria-label={mn ? "Хаах" : "Close"}
                    onClick={() => {
                      setOpen(false);
                      setDrTipOpen(false);
                    }}
                  >
                    <CloseIcon size={12} />
                  </button>
                </div>
              </div>

              {/* 1. Resolution */}
              <div className="ds-opt-section">
                <div className="ds-opt-label-row">
                  <span className="ds-opt-label">
                    {mn ? "Нарийвчлал" : "Resolution"}
                  </span>
                  {resUnsupportedByModel && activeVideoModel && (
                    <span className="ds-opt-meta-chip">
                      {mn
                        ? `${activeVideoModel.label}: дээд ${modelResValues![modelResValues!.length - 1]} → Мастер ${resolution}`
                        : `${activeVideoModel.label}: max ${modelResValues![modelResValues!.length - 1]} → Master ${resolution}`}
                    </span>
                  )}
                </div>
                <div
                  className="ds-opt-seg"
                  role="radiogroup"
                  aria-label={mn ? "Нарийвчлал" : "Resolution"}
                >
                  {RESOLUTIONS.map((item) => {
                    const active = resolution === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className="ds-opt-seg-btn ds-opt-res-btn"
                        data-active={active}
                        onClick={() => onChangeResolution(item.value)}
                      >
                        <span className="ds-opt-res-main">{item.label}</span>
                        <span className="ds-opt-res-sub">
                          {mn ? item.subMn : item.subEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Dynamic Range */}
              <div className="ds-opt-section">
                <div className="ds-opt-label-row">
                  <span className="ds-opt-label">
                    {mn ? "Динамик хүрээ" : "Dynamic Range"}
                  </span>
                  <button
                    type="button"
                    className="ds-opt-info-btn"
                    data-active={drTipOpen}
                    aria-label={mn ? "Динамик хүрээний тайлбар" : "Dynamic range info"}
                    aria-expanded={drTipOpen}
                    onClick={() => setDrTipOpen((v) => !v)}
                    title={
                      mn
                        ? "HDR болон Dolby Vision нь гэрэл сүүдэр, өнгөний өргөн хүрээ болон эцсийн мастерын чанарыг сайжруулна."
                        : "HDR and Dolby Vision enhance tonal latitude, highlight contrast, and mastering quality."
                    }
                  >
                    i
                  </button>
                </div>
                {drTipOpen && (
                  <p className="ds-opt-hint">
                    {mn
                      ? "Стандарт (Rec.709) · HDR (гэрэл сүүдрийн өргөн хүрээ) · Dolby Vision (кино театрын өнгөний гүн + өндөр чанарын мастер)."
                      : "Standard (Rec.709) · HDR (wide highlight & shadow latitude) · Dolby Vision (theatrical contrast curve + high-bitrate mastering)."}
                  </p>
                )}
                <div
                  className="ds-opt-seg"
                  role="radiogroup"
                  aria-label={mn ? "Динамик хүрээ" : "Dynamic Range"}
                >
                  {DYNAMIC_RANGES.map((item) => {
                    const active = dynamicRange === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className="ds-opt-seg-btn"
                        data-active={active}
                        onClick={() => onChangeDynamicRange(item.value)}
                      >
                        {item.value === "dolby_vision" && <DolbyMark />}
                        <span>{mn ? item.labelMn : item.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Duration */}
              <div className="ds-opt-section">
                <div className="ds-opt-label-row">
                  <span className="ds-opt-label">
                    {mn ? "Үзэгдлийн урт" : "Duration"}
                  </span>
                  <span className="ds-opt-sub-note">
                    {mn ? "Нэг кадрын хугацаа" : "Per scene clip"}
                  </span>
                </div>
                <div className="ds-opt-dur-grid">
                  <div className="ds-opt-slider-col">
                    <div className="ds-opt-slider-track-wrap">
                      <input
                        type="range"
                        min={DURATION_MIN}
                        max={DURATION_MAX}
                        step={1}
                        value={safeDuration}
                        aria-label={mn ? "Үзэгдлийн урт (секунд)" : "Clip duration in seconds"}
                        className="ds-opt-range"
                        style={{
                          background: `linear-gradient(to right, var(--accent) 0%, var(--accent-strong) ${sliderPct}%, rgba(255, 255, 255, 0.12) ${sliderPct}%, rgba(255, 255, 255, 0.12) 100%)`,
                        }}
                        onChange={(e) => onChangeClipDuration(clampDuration(Number(e.target.value)))}
                      />
                    </div>
                    <div className="ds-opt-ticks">
                      {DURATION_TICKS.map((tick) => {
                        const pct = ((tick - DURATION_MIN) / (DURATION_MAX - DURATION_MIN)) * 100;
                        return (
                          <button
                            key={tick}
                            type="button"
                            className="ds-opt-tick"
                            data-active={safeDuration === tick}
                            style={{ left: `${pct}%` }}
                            onClick={() => onChangeClipDuration(tick)}
                          >
                            <span className="ds-opt-tick-mark" aria-hidden="true" />
                            <span>{tick}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="ds-opt-stepper">
                    <input
                      type="number"
                      min={DURATION_MIN}
                      max={DURATION_MAX}
                      value={safeDuration}
                      aria-label={mn ? "Секунд" : "Seconds"}
                      className="ds-opt-num-input"
                      onChange={(e) => {
                        const parsed = Number(e.target.value);
                        if (Number.isFinite(parsed)) onChangeClipDuration(clampDuration(parsed));
                      }}
                    />
                    <span className="ds-opt-unit">{mn ? "с" : "s"}</span>
                    <div className="ds-opt-step-arrows">
                      <button
                        type="button"
                        className="ds-opt-step-btn"
                        disabled={safeDuration >= DURATION_MAX}
                        aria-label={mn ? "Нэмэх" : "Increase duration"}
                        onClick={() => onChangeClipDuration(clampDuration(safeDuration + 1))}
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        className="ds-opt-step-btn"
                        disabled={safeDuration <= DURATION_MIN}
                        aria-label={mn ? "Хасах" : "Decrease duration"}
                        onClick={() => onChangeClipDuration(clampDuration(safeDuration - 1))}
                      >
                        ▼
                      </button>
                    </div>
                  </div>
                </div>

                {durExceedsModel && activeVideoModel && (
                  <div className="ds-opt-compat-row">
                    <span>
                      {mn
                        ? `${activeVideoModel.label} дээд тал нь ${modelMaxDur}с дэмжинэ.`
                        : `${activeVideoModel.label} supports up to ${modelMaxDur}s.`}
                    </span>
                    {onSwitchVideoModel && (
                      <button
                        type="button"
                        className="ds-opt-switch-btn"
                        onClick={() => onSwitchVideoModel("seedance-2.5")}
                      >
                        {mn ? "Seedance 2.5 (30с)" : "Seedance 2.5 (30s)"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Ratio */}
              <div className="ds-opt-section">
                <div className="ds-opt-label-row">
                  <span className="ds-opt-label">{mn ? "Харьцаа" : "Ratio"}</span>
                </div>
                <div
                  className="ds-opt-ratios"
                  role="radiogroup"
                  aria-label={mn ? "Харьцаа" : "Ratio"}
                >
                  {RATIOS.map((item) => {
                    const active = activeRatio === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className="ds-opt-ratio-btn"
                        data-active={active}
                        onClick={() => onChangeAspectRatio(item.value)}
                      >
                        <RatioGlyph w={item.w} h={item.h} isAuto={item.isAuto} />
                        <span>{mn ? item.labelMn : item.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="ds-opt-wrap" data-full-width={fullWidth}>
      <button
        ref={triggerRef}
        type="button"
        className="ds-opt-trigger"
        data-open={open}
        data-full-width={fullWidth}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          mn
            ? `Гаралтын тохиргоо: ${resolution}, ${safeDuration}с, ${ratioSummary}`
            : `Render settings: ${resolution}, ${safeDuration}s, ${ratioSummary}`
        }
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ds-opt-trigger-left">
          <span className="ds-opt-trigger-icon" aria-hidden="true">
            <SlidersIcon size={13} />
          </span>
          <span className="ds-opt-summary">
            <span>{resolution}</span>
            <span className="ds-opt-dot" aria-hidden="true">·</span>
            <span>
              {safeDuration}
              {mn ? "с" : "s"}
            </span>
            <span className="ds-opt-dot" aria-hidden="true">·</span>
            <span>{ratioSummary}</span>
            <span className="ds-opt-dot" aria-hidden="true">·</span>
            <span>{countDisplay}</span>
            {drShort && (
              <>
                <span className="ds-opt-dot" aria-hidden="true">·</span>
                <span className="ds-opt-dr-pill">{drShort}</span>
              </>
            )}
          </span>
        </span>
        <span className="ds-opt-caret" data-open={open} aria-hidden="true">
          <CaretDownIcon size={11} />
        </span>
      </button>

      {popoverNode}
    </div>
  );
}
