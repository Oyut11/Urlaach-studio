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
