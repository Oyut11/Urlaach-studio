import { getModel } from "./catalog";

/** Verified approximate OpenRouter USD rates (no-audio defaults unless audio is enabled). */
const VIDEO_RATE_PER_SEC: Record<string, { res720: number; res1080: number; audioExtra?: number }> = {
  "veo-3.1-lite": { res720: 0.03, res1080: 0.05, audioExtra: 0.03 },
  "veo-3.1-fast": { res720: 0.08, res1080: 0.1, audioExtra: 0.02 },
  "veo-3.1": { res720: 0.12, res1080: 0.15, audioExtra: 0.04 },
  "seedance-2.5": { res720: 0.16, res1080: 0.2 },
  "seedance-2.5-flash": { res720: 0.14, res1080: 0.14 },
  "seedance-2.0": { res720: 0.15, res1080: 0.19 },
  "wan-3-prime": { res720: 0.14, res1080: 0.28 },
  "wan-3": { res720: 0.1, res1080: 0.2 },
  "happy-horse-1.1": { res720: 0.08, res1080: 0.14 },
  "minimax-hailuo-2.3": { res720: 0.0817, res1080: 0.0817 },
  "minimax-h3": { res720: 0.08, res1080: 0.08 },
  "flux-3.1-video": { res720: 0.12, res1080: 0.2 },
  "grok-imagine-video-1.5": { res720: 0.14, res1080: 0.25 },
  "grok-imagine-video-1.5-lite": { res720: 0.03, res1080: 0.14 },
  "runway-gen-4.5": { res720: 0.1, res1080: 0.15 },
};

const IMAGE_RATE_PER_GEN: Record<string, number> = {
  "seedream-5.5": 0.04,
  "seedream-5.0-flash": 0.02,
  "nano-banana-3": 0.04,
  "flux-3.1-image": 0.04,
  "flux-3-image": 0.03,
  "minimax-h3-image": 0.03,
  "gpt-image-2.6": 0.05,
  "recraft-4.1": 0.03,
  "qwen-image-2.1": 0.02,
};

export function estimateGenerationCostUsd(
  modelId: string,
  settings: Record<string, unknown>,
  batch = 1,
): number {
  const model = getModel(modelId);
  const count = Math.max(1, batch);

  if (model.surface === "image") {
    const unit = IMAGE_RATE_PER_GEN[model.id] ?? 0.04;
    return Number((unit * count).toFixed(2));
  }

  const rates = VIDEO_RATE_PER_SEC[model.id] ?? { res720: 0.08, res1080: 0.12 };
  const duration = typeof settings.duration === "number" ? settings.duration : 5;
  const res = String(settings.resolution ?? "1080p").toLowerCase();
  const withAudio = settings.generateAudio === true;

  let perSec = res.includes("720") || res.includes("480") ? rates.res720 : rates.res1080;
  if (res.includes("4k")) perSec = perSec * 2;
  if (withAudio && rates.audioExtra) perSec += rates.audioExtra;

  return Number((perSec * duration * count).toFixed(2));
}

export function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

/** Reference exchange rate (USD -> MNT) for approximate local budget estimates.
 *  Override at build/runtime with NEXT_PUBLIC_USD_TO_MNT_RATE when needed. */
export const DEFAULT_USD_TO_MNT_RATE = 3450;

export function getUsdToMntRate(): number {
  const raw =
    typeof process !== "undefined" ? process.env.NEXT_PUBLIC_USD_TO_MNT_RATE?.trim() : undefined;
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return DEFAULT_USD_TO_MNT_RATE;
}

export function usdToMnt(amountUsd: number, rate = getUsdToMntRate()): number {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return 0;
  return Math.round(amountUsd * rate);
}

export function formatMnt(amountUsd: number, rate = getUsdToMntRate()): string {
  return `~${usdToMnt(amountUsd, rate).toLocaleString("en-US")}₮`;
}

/** Formats a USD estimate as Mongolian tugrugs (₮) when MN is active, or USD ($) when EN is active. */
export function formatCost(amountUsd: number, locale: "mn" | "en", rate?: number): string {
  return locale === "mn" ? formatMnt(amountUsd, rate) : formatUsd(amountUsd);
}

export type WholeVideoBudgetBreakdown = {
  elementsUsd: number;
  keyframesUsd: number;
  videosUsd: number;
  totalUsd: number;
};

/** Estimates the full pre-generation budget (elements + keyframes + video clips) in USD. */
export function estimateWholeVideoBudgetUsd(params: {
  missingElementCount: number;
  missingKeyframeCount: number;
  pendingVideoShots: ReadonlyArray<{ duration?: number; modelId?: string }>;
  imageModelId: string;
  videoModelId: string;
  resolution?: string;
}): WholeVideoBudgetBreakdown {
  const elementsUsd =
    params.missingElementCount > 0
      ? estimateGenerationCostUsd(params.imageModelId, {}, params.missingElementCount)
      : 0;
  const keyframesUsd =
    params.missingKeyframeCount > 0
      ? estimateGenerationCostUsd(params.imageModelId, {}, params.missingKeyframeCount)
      : 0;
  const res = params.resolution ?? "720p";
  const videosUsd = params.pendingVideoShots.reduce(
    (sum, shot) =>
      sum +
      estimateGenerationCostUsd(shot.modelId || params.videoModelId, {
        duration: shot.duration ?? 5,
        resolution: res,
      }),
    0,
  );
  return {
    elementsUsd: Number(elementsUsd.toFixed(2)),
    keyframesUsd: Number(keyframesUsd.toFixed(2)),
    videosUsd: Number(videosUsd.toFixed(2)),
    totalUsd: Number((elementsUsd + keyframesUsd + videosUsd).toFixed(2)),
  };
}
