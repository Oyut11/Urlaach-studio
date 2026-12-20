"use client";

import { submitGeneration } from "./actions";
import { OPENROUTER_MODELS, isDurationValidForModel } from "./catalog/openrouter-models";
import type { GenerationPlane, MediaItem } from "./catalog/types";
import type { GenerationStatus, QueuedGeneration } from "./platform";
import { POLL_DEADLINE_MS, watchRequest } from "./poll";
import { estimateGenerationCostUsd } from "./pricing";
import type { ProjectChapter, ProjectWorldLock } from "./stores/chapters";
import { compileCinemaPrompt, resolveScopedElements, type CinemaPresets } from "./stores/cinema";
import type { StudioElement } from "./stores/elements";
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

/**
 * Clamps any shot duration to the nearest valid duration supported by `videoModelId`.
 */
export function clampDurationForModel(
  desiredSec: number,
  videoModelId: string,
): { duration: number; clamped: boolean; maxModelSec: number } {
  const model = OPENROUTER_MODELS.find((m) => m.id === videoModelId && m.surface === "video");
  const field = model?.settings.duration;
  if (!field || field.type !== "range") {
    return { duration: Math.max(4, Math.round(desiredSec || 6)), clamped: false, maxModelSec: 8 };
  }
  const rounded = Math.round(desiredSec || field.default);
  if (isDurationValidForModel(field, rounded)) {
    return { duration: rounded, clamped: false, maxModelSec: field.max };
  }
  const step = field.step && field.step > 0 ? field.step : 1;
  if (rounded <= field.min) {
    return { duration: field.min, clamped: rounded !== field.min, maxModelSec: field.max };
  }
  if (rounded >= field.max) {
    return { duration: field.max, clamped: rounded !== field.max, maxModelSec: field.max };
  }
  const stepsUp = Math.ceil((rounded - field.min) / step);
  const snapped = Math.min(field.max, field.min + stepsUp * step);
  return { duration: snapped, clamped: snapped !== rounded, maxModelSec: field.max };
}

/** Resolves a model-safe resolution & aspect ratio settings object. */
function buildModelSettings(
  modelId: string,
  preferredAspectRatio: string,
  extra?: { duration?: number; generateAudio?: boolean },
): Record<string, unknown> {
  const model = OPENROUTER_MODELS.find((m) => m.id === modelId);
  const settings: Record<string, unknown> = {};
  if (!model) return settings;

  const ar = model.settings.aspectRatio;
  if (ar?.type === "enum") {
    settings.aspectRatio = ar.values.includes(preferredAspectRatio)
      ? preferredAspectRatio
      : ar.default;
  }

  const res = model.settings.resolution;
  if (res?.type === "enum") {
    settings.resolution = res.default;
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
}): { count: number; totalUsd: number } {
  const { kind, modelId } = params;
  const model = OPENROUTER_MODELS.find((m) => m.id === modelId);
  const defaultRes = model?.settings.resolution?.type === "enum" ? model.settings.resolution.default : undefined;

  if (kind === "elements") {
    const count = Math.max(0, params.missingElementCount ?? 0);
    if (count === 0) return { count: 0, totalUsd: 0 };
    const perImg = estimateGenerationCostUsd(modelId, { resolution: defaultRes }, 1);
    return { count, totalUsd: Math.round(perImg * count * 1000) / 1000 };
  }

  if (kind === "keyframes") {
    const pending = (params.shots ?? []).filter((s) => !s.keyframeUrl);
    if (pending.length === 0) return { count: 0, totalUsd: 0 };
    const perImg = estimateGenerationCostUsd(modelId, { resolution: defaultRes }, 1);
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
      { resolution: defaultRes, duration, generateAudio: false },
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
  styleNote?: string;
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
      const roleHint =
        el.kind === "character"
          ? "cinematic character reference portrait, clear face and wardrobe, neutral studio background, ultra sharp"
          : el.kind === "location"
            ? "cinematic environment establishing reference plate, architectural clarity, clean atmospheric lighting"
            : "clean high-craft product and prop studio reference plate, crisp material detail";
      const promptParts = [
        `${el.name}. ${el.description.trim()}`.trim(),
        roleHint,
        params.styleNote?.trim() || "",
      ].filter(Boolean);

      const plane: GenerationPlane = {
        model: params.imageModelId,
        prompt: { text: promptParts.join(". ") },
        media: {},
        settings: buildModelSettings(params.imageModelId, params.aspectRatio),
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
  prevChapterLastFrameUrl?: string;
  imageModelId: string;
  aspectRatio: string;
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
        prompt: { text: compiledPrompt || shot.prompt || shot.title },
        media: refs.length > 0 ? { reference: refs } : {},
        settings: buildModelSettings(params.imageModelId, params.aspectRatio),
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
  videoModelId: string;
  aspectRatio: string;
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
        prompt: { text: compiledPrompt || shot.prompt || shot.title },
        media: {
          start: [startItem],
          ...(refs.length > 0 ? { reference: refs } : {}),
        },
        settings: buildModelSettings(params.videoModelId, params.aspectRatio, {
          duration,
          generateAudio: false,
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
