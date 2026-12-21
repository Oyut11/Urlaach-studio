"use client";

import { submitGeneration } from "./actions";
import { OPENROUTER_MODELS, clampDurationForModel } from "./catalog/openrouter-models";

export { clampDurationForModel };
import type { GenerationPlane, MediaItem } from "./catalog/types";
import type { GenerationStatus, QueuedGeneration } from "./platform";
import { POLL_DEADLINE_MS, watchRequest } from "./poll";
import { estimateGenerationCostUsd } from "./pricing";
import type { ProjectChapter, ProjectWorldLock } from "./stores/chapters";
import { compileCinemaPrompt, resolveScopedElements, type CinemaPresets } from "./stores/cinema";
import type { StudioElement } from "./stores/elements";
import {
  compileLockedStyleDirective,
  type LockedVisualStyle,
  type ProjectDynamicRange,
  type ProjectResolution,
} from "./stores/projects";
import type { StoryboardShot } from "./stores/storyboard";

export type CrewStage = "idle" | "voice" | "elements" | "keyframes" | "videos";

export type CrewProgress = {
  stage: CrewStage;
  total: number;
  completed: number;
  skipped: number;
  failed: number;
  currentLabel: string;
  errors: string[];
  warnings: string[];
  cancelled?: boolean;
};

export type FittedDurationResult = {
  duration: number;
  clipped: boolean;
  maxModelSec: number;
  spokenSec: number;
};

export type TtsBatchResponse = {
  url: string;
  cached?: boolean;
  voice?: string;
  durationSec?: number;
};

export type CrewDeps = {
  submit: (plane: GenerationPlane) => Promise<QueuedGeneration>;
  watch: (requestId: string, opts?: { deadline?: number }) => Promise<GenerationStatus>;
  synthesizeTts: (
    payload: {
      text: string;
      voiceId: string;
      actingStateId: string;
      projectId: string;
      shotId: string;
    },
    signal?: AbortSignal,
  ) => Promise<TtsBatchResponse>;
};

const DEFAULT_VOICE_BREATHING_BUFFER_SEC = 0.4;

const defaultDeps: CrewDeps = {
  submit: submitGeneration,
  watch: watchRequest,
  synthesizeTts: async (payload, signal) => {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as TtsBatchResponse & { error?: string };
    if (!res.ok || !data.url) {
      throw new Error(data.error || `TTS HTTP ${res.status}`);
    }
    return data;
  },
};

/**
 * Picks the smallest valid clip duration supported by `videoModelId` that fits
 * `spokenSec + 0.4s` breathing room. Flags `clipped: true` if speech exceeds the model's max.
 */
export function pickFittedShotDuration(
  spokenSec: number,
  videoModelId: string,
  bufferSec = DEFAULT_VOICE_BREATHING_BUFFER_SEC,
): FittedDurationResult {
  const model = OPENROUTER_MODELS.find((m) => m.id === videoModelId && m.surface === "video");
  const field = model?.settings.duration;
  const min = field?.type === "range" ? field.min : 4;
  const max = field?.type === "range" ? field.max : 8;
  const step = field?.type === "range" && field.step && field.step > 0 ? field.step : 1;
  const fallback = field?.type === "range" ? field.default : 6;

  if (!Number.isFinite(spokenSec) || spokenSec <= 0) {
    return { duration: fallback, clipped: false, maxModelSec: max, spokenSec: 0 };
  }

  const needed = spokenSec + Math.max(0, bufferSec);
  for (let d = min; d <= max; d += step) {
    if (d >= needed) {
      return { duration: d, clipped: false, maxModelSec: max, spokenSec };
    }
  }
  return { duration: max, clipped: true, maxModelSec: max, spokenSec };
}

function dynamicRangeDirective(dr?: ProjectDynamicRange): string {
  if (dr === "hdr") {
    return "high dynamic range HDR cinematography, luminous highlight roll-off, rich shadow detail, wide 10-bit color volume";
  }
  if (dr === "dolby_vision") {
    return "Dolby Vision theatrical cinema mastering look, deep obsidian blacks, gleaming specular highlights, expanded tonal latitude";
  }
  return "";
}

function appendDynamicRange(prompt: string, dr?: ProjectDynamicRange): string {
  const dir = dynamicRangeDirective(dr);
  if (!dir) return prompt;
  if (prompt.toLowerCase().includes("hdr") || prompt.toLowerCase().includes("dolby vision")) {
    return prompt;
  }
  return `${prompt.replace(/[.\s]+$/, "")}. ${dir}.`;
}

function resolveModelResolution(
  surface: "image" | "video",
  supported: readonly string[],
  fallback: string,
  preferred?: ProjectResolution,
): string {
  if (!preferred) return fallback;
  if (surface === "video") {
    if (supported.includes(preferred)) return preferred;
    if (preferred === "4K") {
      if (supported.includes("2K")) return "2K";
      if (supported.includes("1080p")) return "1080p";
      if (supported.includes("768p")) return "768p";
      if (supported.includes("720p")) return "720p";
    }
    if (preferred === "1080p") {
      if (supported.includes("768p")) return "768p";
      if (supported.includes("720p")) return "720p";
    }
    if (preferred === "720p") {
      if (supported.includes("768p")) return "768p";
      if (supported.includes("480p")) return "480p";
    }
    return fallback;
  }
  // Image surface: map 720p -> 1K, 1080p -> 1.5K or 2K, 4K -> 2K
  if (preferred === "720p" && supported.includes("1K")) return "1K";
  if (preferred === "4K" && supported.includes("2K")) return "2K";
  if (preferred === "1080p") {
    if (supported.includes("1.5K")) return "1.5K";
    if (supported.includes("2K")) return "2K";
    if (supported.includes("1K")) return "1K";
  }
  return fallback;
}

function resolveModelAspectRatio(
  supported: readonly string[],
  fallback: string,
  preferred: string,
): string {
  if (supported.includes(preferred)) return preferred;
  // Preserve orientation when a widescreen ratio like 21:9 is not natively listed
  if (preferred === "21:9" && supported.includes("16:9")) return "16:9";
  if (preferred === "4:5" && supported.includes("3:4")) return "3:4";
  return fallback;
}

/** Resolves a model-safe resolution & aspect ratio settings object. */
function buildModelSettings(
  modelId: string,
  preferredAspectRatio: string,
  extra?: { duration?: number; generateAudio?: boolean; resolution?: ProjectResolution },
): Record<string, unknown> {
  const model = OPENROUTER_MODELS.find((m) => m.id === modelId);
  const settings: Record<string, unknown> = {};
  if (!model) return settings;

  const ar = model.settings.aspectRatio;
  if (ar?.type === "enum") {
    settings.aspectRatio = resolveModelAspectRatio(ar.values, ar.default, preferredAspectRatio);
  }

  const res = model.settings.resolution;
  if (res?.type === "enum") {
    settings.resolution = resolveModelResolution(
      model.surface,
      res.values,
      res.default,
      extra?.resolution,
    );
  }

  const out = model.settings.outputFormat;
  if (out?.type === "enum") {
    settings.outputFormat = out.default;
  }

  if (typeof extra?.duration === "number" && model.settings.duration?.type === "range") {
    settings.duration = clampDurationForModel(extra.duration, modelId).duration;
  }

  if (model.settings.generateAudio?.type === "boolean") {
    settings.generateAudio = extra?.generateAudio ?? false;
  }

  return settings;
}

function toReferenceMedia(urls: string[], modelId: string): MediaItem[] {
  const model = OPENROUTER_MODELS.find((m) => m.id === modelId);
  const maxRefs = model?.roles.reference ?? 0;
  if (maxRefs <= 0) return [];
  const unique = Array.from(new Set(urls.filter((u) => typeof u === "string" && u.trim().length > 0)));
  return unique.slice(0, maxRefs).map((url, idx) => ({
    id: `crew-ref-${idx}-${Date.now().toString(36)}`,
    url,
    role: "reference" as const,
  }));
}

/** Races an async task against an AbortSignal cleanly without leaking listeners. */
async function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  let onAbort: (() => void) | null = null;
  const abortPromise = new Promise<never>((_, reject) => {
    onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([promise, abortPromise]);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  return false;
}

/** Bounded worker-pool runner honoring AbortSignal. */
async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  signal: AbortSignal | undefined,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1));
  let cursor = 0;

  const runners = Array.from({ length: limit }, async () => {
    while (cursor < items.length) {
      if (signal?.aborted) return;
      const idx = cursor++;
      const item = items[idx]!;
      await worker(item, idx);
    }
  });

  await Promise.all(runners);
}

/** Grounded batch USD cost estimator for chapter keyframe or video runs. */
export function estimateChapterBatchCostUsd(params: {
  kind: "elements" | "keyframes" | "videos";
  modelId: string;
  shots?: readonly StoryboardShot[];
  missingElementCount?: number;
  resolution?: ProjectResolution;
}): { count: number; totalUsd: number } {
  const { kind, modelId } = params;
  const model = OPENROUTER_MODELS.find((m) => m.id === modelId);
  const resField = model?.settings.resolution;
  const effectiveRes =
    model && resField?.type === "enum"
      ? resolveModelResolution(model.surface, resField.values, resField.default, params.resolution)
      : undefined;

  if (kind === "elements") {
    const count = Math.max(0, params.missingElementCount ?? 0);
    if (count === 0) return { count: 0, totalUsd: 0 };
    const perImg = estimateGenerationCostUsd(modelId, { resolution: effectiveRes }, 1);
    return { count, totalUsd: Math.round(perImg * count * 1000) / 1000 };
  }

  if (kind === "keyframes") {
    const pending = (params.shots ?? []).filter((s) => !s.keyframeUrl);
    if (pending.length === 0) return { count: 0, totalUsd: 0 };
    const perImg = estimateGenerationCostUsd(modelId, { resolution: effectiveRes }, 1);
    return { count: pending.length, totalUsd: Math.round(perImg * pending.length * 1000) / 1000 };
  }

  // Strictly count only approved keyframes that do not yet have a rendered video
  const approvedPending = (params.shots ?? []).filter(
    (s) => s.keyframeApproved && Boolean(s.keyframeUrl) && !s.videoUrl,
  );
  if (approvedPending.length === 0) return { count: 0, totalUsd: 0 };
  let total = 0;
  for (const shot of approvedPending) {
    const { duration } = clampDurationForModel(shot.duration, modelId);
    total += estimateGenerationCostUsd(
      modelId,
      { resolution: effectiveRes, duration, generateAudio: false },
      1,
    );
  }
  return { count: approvedPending.length, totalUsd: Math.round(total * 1000) / 1000 };
}

/**
 * 1. Voice Crew Subagent:
 * Synthesizes missing Duut Lab Mongolian voiceover for every shot with subtitle text,
 * binds `voiceAudioUrl`, and auto-fits `shot.duration` to the actual spoken seconds.
 */
export async function runBatchVoiceCrew(params: {
  projectId: string;
  shots: readonly StoryboardShot[];
  videoModelId: string;
  defaultVoiceActorId?: string;
  updateShot: (projectId: string, shotId: string, patch: Partial<StoryboardShot>) => void;
  onProgress?: (p: CrewProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
  deps?: Partial<CrewDeps>;
}): Promise<CrewProgress> {
  const deps: CrewDeps = { ...defaultDeps, ...params.deps };
  const pending = params.shots.filter((s) => s.subtitle.trim().length > 0 && !s.voiceAudioUrl);
  const skipped = params.shots.length - pending.length;

  const progress: CrewProgress = {
    stage: "voice",
    total: pending.length,
    completed: 0,
    skipped,
    failed: 0,
    currentLabel: "",
    errors: [],
    warnings: [],
  };
  params.onProgress?.({ ...progress });

  if (pending.length === 0) {
    return progress;
  }

  await runWithConcurrency(pending, params.concurrency ?? 3, params.signal, async (shot) => {
    if (params.signal?.aborted) return;
    progress.currentLabel = shot.title;
    params.onProgress?.({ ...progress });

    try {
      const voiceId = shot.voiceActorId || params.defaultVoiceActorId || "mn-bat";
      const actingStateId = shot.actingStateId || "calm";
      const res = await deps.synthesizeTts(
        {
          text: shot.subtitle.trim(),
          voiceId,
          actingStateId,
          projectId: params.projectId,
          shotId: shot.id,
        },
        params.signal,
      );

      const patch: Partial<StoryboardShot> = {
        voiceAudioUrl: res.url,
        voiceActorId: voiceId,
        actingStateId,
      };

      if (typeof res.durationSec === "number" && res.durationSec > 0) {
        const fitted = pickFittedShotDuration(res.durationSec, params.videoModelId);
        patch.duration = fitted.duration;
        if (fitted.clipped) {
          progress.warnings.push(
            `${shot.title}: яриа ${res.durationSec.toFixed(1)}с (сонгосон видео загвар дээд тал нь ${fitted.maxModelSec}с — Seedance 2.5 эсвэл Wan 3.0 сонговол бүтэн багтана).`,
          );
        }
      } else {
        progress.warnings.push(
          `${shot.title}: дууны уртыг хэмжиж чадаагүй тул хугацааг (${shot.duration}с) хэвээр үлдээлээ.`,
        );
      }

      params.updateShot(params.projectId, shot.id, patch);
      progress.completed += 1;
    } catch (err) {
      if (isAbortError(err)) {
        progress.cancelled = true;
        return;
      }
      progress.failed += 1;
      progress.errors.push(
        `${shot.title}: ${err instanceof Error ? err.message : "Дуу хоолой үүсгэхэд алдаа гарлаа"}`,
      );
    }
    params.onProgress?.({ ...progress });
  });

  if (params.signal?.aborted) {
    progress.cancelled = true;
  }
  progress.currentLabel = "";
  params.onProgress?.({ ...progress });
  return progress;
}

const VISUAL_ELEMENT_KINDS = new Set(["character", "location", "prop", "brand"]);

/**
 * 2A. Asset Sheet Crew Subagent:
 * Generates missing reference sheets for locked visual elements (`character | location | prop | brand`)
 * using the user-approved image model.
 */
export async function runBatchElementSheetsCrew(params: {
  elements: readonly StudioElement[];
  imageModelId: string;
  aspectRatio: string;
  resolution?: ProjectResolution;
  dynamicRange?: ProjectDynamicRange;
  styleNote?: string;
  lockedStyle?: LockedVisualStyle;
  updateElement: (id: string, patch: Partial<Omit<StudioElement, "id" | "createdAt">>) => void;
  onProgress?: (p: CrewProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
  deps?: Partial<CrewDeps>;
}): Promise<CrewProgress> {
  const deps: CrewDeps = { ...defaultDeps, ...params.deps };
  const visual = params.elements.filter((el) => VISUAL_ELEMENT_KINDS.has(el.kind));
  const pending = visual.filter((el) => !el.imageUrl);
  const skipped = visual.length - pending.length;

  const progress: CrewProgress = {
    stage: "elements",
    total: pending.length,
    completed: 0,
    skipped,
    failed: 0,
    currentLabel: "",
    errors: [],
    warnings: [],
  };
  params.onProgress?.({ ...progress });

  if (pending.length === 0) {
    return progress;
  }

  await runWithConcurrency(pending, params.concurrency ?? 2, params.signal, async (el) => {
    if (params.signal?.aborted) return;
    progress.currentLabel = el.name;
    params.onProgress?.({ ...progress });

    try {
      const verbatimStyle = compileLockedStyleDirective(params.lockedStyle, params.styleNote);
      const roleHint =
        el.kind === "character"
          ? "character reference sheet, clear face, hairstyle, and wardrobe, clean uncluttered background"
          : el.kind === "location"
            ? "environment establishing reference plate, architectural clarity, coherent lighting"
            : "product and prop reference plate, crisp material and silhouette detail";
      // Place the user's exact locked visual style FIRST so reference sheets match the exact medium
      const promptParts = [
        verbatimStyle,
        `${el.name}. ${el.description.trim()}`.trim(),
        roleHint,
      ].filter(Boolean);

      const plane: GenerationPlane = {
        model: params.imageModelId,
        prompt: { text: appendDynamicRange(promptParts.join(". "), params.dynamicRange) },
        media: {},
        settings: buildModelSettings(params.imageModelId, params.aspectRatio, {
          resolution: params.resolution,
        }),
      };

      const queued = await raceWithAbort(deps.submit(plane), params.signal);
      const status = await raceWithAbort(
        deps.watch(queued.requestId, { deadline: Date.now() + POLL_DEADLINE_MS }),
        params.signal,
      );

      if (status.status !== "completed" || !status.images?.[0]?.url) {
        throw new Error(
          typeof status.error === "string"
            ? status.error
            : `Зураг үүсгэлт амжилтгүй (${status.status})`,
        );
      }

      params.updateElement(el.id, { imageUrl: status.images[0].url });
      progress.completed += 1;
    } catch (err) {
      if (isAbortError(err)) {
        progress.cancelled = true;
        return;
      }
      progress.failed += 1;
      progress.errors.push(
        `${el.name}: ${err instanceof Error ? err.message : "Лавлах зураг үүсгэхэд алдаа гарлаа"}`,
      );
    }
    params.onProgress?.({ ...progress });
  });

  if (params.signal?.aborted) {
    progress.cancelled = true;
  }
  progress.currentLabel = "";
  params.onProgress?.({ ...progress });
  return progress;
}

/**
 * 2B. Keyframe Crew Subagent:
 * Generates missing Stage 2 Core Images (keyframes) for a chapter using the user-approved
 * image model, compiling `@handles`, locked world references, `styleNote`, and optional
 * cross-chapter continuity frame from the previous chapter.
 */
export async function runBatchKeyframesCrew(params: {
  projectId: string;
  chapter: ProjectChapter;
  shots: readonly StoryboardShot[];
  elements: StudioElement[];
  presets: CinemaPresets;
  worldLock?: ProjectWorldLock;
  lockedStyle?: LockedVisualStyle;
  prevChapterLastFrameUrl?: string;
  imageModelId: string;
  aspectRatio: string;
  resolution?: ProjectResolution;
  dynamicRange?: ProjectDynamicRange;
  updateShot: (projectId: string, shotId: string, patch: Partial<StoryboardShot>) => void;
  onProgress?: (p: CrewProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
  deps?: Partial<CrewDeps>;
}): Promise<CrewProgress> {
  const deps: CrewDeps = { ...defaultDeps, ...params.deps };
  const pending = params.shots.filter((s) => !s.keyframeUrl);
  const skipped = params.shots.length - pending.length;
  const firstShotId = params.shots[0]?.id;

  const progress: CrewProgress = {
    stage: "keyframes",
    total: pending.length,
    completed: 0,
    skipped,
    failed: 0,
    currentLabel: "",
    errors: [],
    warnings: [],
  };
  params.onProgress?.({ ...progress });

  if (pending.length === 0) {
    return progress;
  }

  // Fallback locked world refs when a shot mentions no explicit @handle
  const scopedElements = resolveScopedElements(params.elements, params.chapter.index);
  const lockedFallbackRefs = scopedElements
    .filter((el) => el.locked || params.worldLock?.elementIds.includes(el.id))
    .flatMap((el) => [el.imageUrl, ...(el.referenceImages ?? [])])
    .filter((u): u is string => Boolean(u));

  await runWithConcurrency(pending, params.concurrency ?? 2, params.signal, async (shot) => {
    if (params.signal?.aborted) return;
    progress.currentLabel = shot.title;
    params.onProgress?.({ ...progress });

    try {
      const { compiledPrompt, referencedImages } = compileCinemaPrompt(
        shot.prompt,
        params.presets,
        params.elements,
        {
          activeChapterIndex: params.chapter.index,
          styleNote: params.worldLock?.styleNote,
          lockedStyle: params.lockedStyle,
        },
      );

      const refUrls = [...referencedImages];
      if (
        shot.id === firstShotId &&
        params.chapter.continuityFromPrev &&
        params.prevChapterLastFrameUrl &&
        !refUrls.includes(params.prevChapterLastFrameUrl)
      ) {
        refUrls.unshift(params.prevChapterLastFrameUrl);
      }
      if (refUrls.length === 0 && lockedFallbackRefs.length > 0) {
        refUrls.push(...lockedFallbackRefs.slice(0, 2));
      }

      const refs = toReferenceMedia(refUrls, params.imageModelId);
      const plane: GenerationPlane = {
        model: params.imageModelId,
        prompt: {
          text: appendDynamicRange(
            compiledPrompt || shot.prompt || shot.title,
            params.dynamicRange,
          ),
        },
        media: refs.length > 0 ? { reference: refs } : {},
        settings: buildModelSettings(params.imageModelId, params.aspectRatio, {
          resolution: params.resolution,
        }),
      };

      const queued = await raceWithAbort(deps.submit(plane), params.signal);
      const status = await raceWithAbort(
        deps.watch(queued.requestId, { deadline: Date.now() + POLL_DEADLINE_MS }),
        params.signal,
      );

      if (status.status !== "completed" || !status.images?.[0]?.url) {
        throw new Error(
          typeof status.error === "string"
            ? status.error
            : `Гол зураг үүсгэлт амжилтгүй (${status.status})`,
        );
      }

      // Stage 2 Core Images always arrive unapproved so the user inspects before Stage 3 Video
      params.updateShot(params.projectId, shot.id, {
        keyframeUrl: status.images[0].url,
        keyframeApproved: false,
      });
      progress.completed += 1;
    } catch (err) {
      if (isAbortError(err)) {
        progress.cancelled = true;
        return;
      }
      progress.failed += 1;
      progress.errors.push(
        `${shot.title}: ${err instanceof Error ? err.message : "Гол зураг үүсгэхэд алдаа гарлаа"}`,
      );
    }
    params.onProgress?.({ ...progress });
  });

  if (params.signal?.aborted) {
    progress.cancelled = true;
  }
  progress.currentLabel = "";
  params.onProgress?.({ ...progress });
  return progress;
}

/**
 * 3. Video Crew Subagent (Strictly Gated on Core Image Approval):
 * Dispatches ONLY shots where `keyframeApproved === true && Boolean(keyframeUrl) && !videoUrl`
 * to the user-approved video model with bounded concurrency.
 */
export async function runBatchVideosCrew(params: {
  projectId: string;
  chapter: ProjectChapter;
  shots: readonly StoryboardShot[];
  elements: StudioElement[];
  presets: CinemaPresets;
  worldLock?: ProjectWorldLock;
  lockedStyle?: LockedVisualStyle;
  videoModelId: string;
  aspectRatio: string;
  resolution?: ProjectResolution;
  dynamicRange?: ProjectDynamicRange;
  updateShot: (projectId: string, shotId: string, patch: Partial<StoryboardShot>) => void;
  onProgress?: (p: CrewProgress) => void;
  signal?: AbortSignal;
  concurrency?: number;
  deps?: Partial<CrewDeps>;
}): Promise<CrewProgress> {
  const deps: CrewDeps = { ...defaultDeps, ...params.deps };
  const approvedReady = params.shots.filter(
    (s) => s.keyframeApproved === true && Boolean(s.keyframeUrl) && !s.videoUrl,
  );
  const unapprovedCount = params.shots.filter(
    (s) => !s.videoUrl && !(s.keyframeApproved === true && Boolean(s.keyframeUrl)),
  ).length;
  const skipped = params.shots.length - approvedReady.length;

  const progress: CrewProgress = {
    stage: "videos",
    total: approvedReady.length,
    completed: 0,
    skipped,
    failed: 0,
    currentLabel: "",
    errors: [],
    warnings: [],
  };

  if (unapprovedCount > 0) {
    progress.warnings.push(
      `${unapprovedCount} үзэгдлийн гол зураг батлагдаагүй тул алгаслаа (эхлээд гол зургийг батална уу).`,
    );
  }
  params.onProgress?.({ ...progress });

  if (approvedReady.length === 0) {
    return progress;
  }

  await runWithConcurrency(approvedReady, params.concurrency ?? 2, params.signal, async (shot) => {
    if (params.signal?.aborted) return;
    progress.currentLabel = shot.title;
    params.onProgress?.({ ...progress });

    try {
      const { compiledPrompt, referencedImages } = compileCinemaPrompt(
        shot.prompt,
        params.presets,
        params.elements,
        {
          activeChapterIndex: params.chapter.index,
          styleNote: params.worldLock?.styleNote,
          lockedStyle: params.lockedStyle,
        },
      );

      const { duration, clamped, maxModelSec } = clampDurationForModel(
        shot.duration,
        params.videoModelId,
      );
      if (clamped) {
        progress.warnings.push(
          `${shot.title}: хугацаа ${shot.duration}с байсныг загварын зөвшөөрөх ${duration}с (дээд ${maxModelSec}с) болгож тохирууллаа.`,
        );
      }

      const startItem: MediaItem = {
        id: `crew-start-${shot.id}`,
        url: shot.keyframeUrl!,
        role: "start",
      };
      const refs = toReferenceMedia(referencedImages, params.videoModelId);

      const plane: GenerationPlane = {
        model: params.videoModelId,
        prompt: {
          text: appendDynamicRange(
            compiledPrompt || shot.prompt || shot.title,
            params.dynamicRange,
          ),
        },
        media: {
          start: [startItem],
          ...(refs.length > 0 ? { reference: refs } : {}),
        },
        settings: buildModelSettings(params.videoModelId, params.aspectRatio, {
          duration,
          generateAudio: false,
          resolution: params.resolution,
        }),
      };

      const queued = await raceWithAbort(deps.submit(plane), params.signal);
      const status = await raceWithAbort(
        deps.watch(queued.requestId, { deadline: Date.now() + POLL_DEADLINE_MS }),
        params.signal,
      );

      if (status.status !== "completed" || !status.video?.url) {
        throw new Error(
          typeof status.error === "string"
            ? status.error
            : `Видео үүсгэлт амжилтгүй (${status.status})`,
        );
      }

      params.updateShot(params.projectId, shot.id, {
        videoUrl: status.video.url,
        modelId: params.videoModelId,
        duration,
      });
      progress.completed += 1;
    } catch (err) {
      if (isAbortError(err)) {
        progress.cancelled = true;
        return;
      }
      progress.failed += 1;
      progress.errors.push(
        `${shot.title}: ${err instanceof Error ? err.message : "Видео үүсгэхэд алдаа гарлаа"}`,
      );
    }
    params.onProgress?.({ ...progress });
  });

  if (params.signal?.aborted) {
    progress.cancelled = true;
  }
  progress.currentLabel = "";
  params.onProgress?.({ ...progress });
  return progress;
}
