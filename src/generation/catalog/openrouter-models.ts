import type { ModelEntry } from "./types";

const ASPECT_IMAGE = ["9:16", "16:9", "1:1", "3:4", "4:3", "2:3", "3:2", "4:5"] as const;
const ASPECT_VIDEO = ["9:16", "16:9", "1:1", "3:4", "4:3"] as const;

export type OpenRouterModelEntry = ModelEntry & {
  openrouterId: string;
};

function orImage(
  id: string,
  label: string,
  openrouterId: string,
  opts?: { resolutions?: readonly string[]; maxRefs?: number },
): OpenRouterModelEntry {
  const resolutions = opts?.resolutions ?? (["1K", "2K"] as const);
  return {
    id,
    surface: "image",
    label,
    openrouterId,
    roles: { reference: opts?.maxRefs ?? 4 },
    settings: {
      aspectRatio: { type: "enum", values: ASPECT_IMAGE, default: "9:16" },
      resolution: { type: "enum", values: resolutions, default: resolutions[0] ?? "1K" },
      outputFormat: { type: "enum", values: ["png", "jpeg"], default: "png" },
    },
  };
}

function orVideo(
  id: string,
  label: string,
  openrouterId: string,
  opts: {
    resolutions: readonly string[];
    defaultRes: string;
    minDur: number;
    maxDur: number;
    defaultDur: number;
    stepDur?: number;
    hasEndFrame?: boolean;
    maxRefs?: number;
    generateAudio?: boolean;
  },
): OpenRouterModelEntry {
  const roles: ModelEntry["roles"] = { start: 1 };
  if (opts.hasEndFrame) roles.end = 1;
  if (opts.maxRefs) roles.reference = opts.maxRefs;

  const settings: ModelEntry["settings"] = {
    aspectRatio: { type: "enum", values: ASPECT_VIDEO, default: "9:16" },
    resolution: { type: "enum", values: opts.resolutions, default: opts.defaultRes },
    duration: {
      type: "range",
      min: opts.minDur,
      max: opts.maxDur,
      default: opts.defaultDur,
      ...(opts.stepDur ? { step: opts.stepDur } : {}),
    },
  };
  if (opts.generateAudio !== undefined) {
    settings.generateAudio = { type: "boolean", default: opts.generateAudio };
  }

  return {
    id,
    surface: "video",
    label,
    openrouterId,
    roles,
    settings,
  };
}

export const OPENROUTER_MODELS: readonly OpenRouterModelEntry[] = [
  // --- Video Models (Verified live on OpenRouter /api/v1/videos) ---
  orVideo("veo-3.1-lite", "Veo 3.1 Lite", "google/veo-3.1-lite", {
    resolutions: ["720p", "1080p"],
    defaultRes: "1080p",
    minDur: 4,
    maxDur: 8,
    defaultDur: 8,
    stepDur: 2,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("veo-3.1-fast", "Veo 3.1 Fast", "google/veo-3.1-fast", {
    resolutions: ["720p", "1080p", "4K"],
    defaultRes: "1080p",
    minDur: 4,
    maxDur: 8,
    defaultDur: 8,
    stepDur: 2,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("veo-3.1", "Veo 3.1", "google/veo-3.1", {
    resolutions: ["720p", "1080p", "4K"],
    defaultRes: "1080p",
    minDur: 4,
    maxDur: 8,
    defaultDur: 8,
    stepDur: 2,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("seedance-2.5", "Seedance 2.5", "bytedance/seedance-2.5", {
    resolutions: ["480p", "720p", "1080p"],
    defaultRes: "1080p",
    minDur: 4,
    maxDur: 30,
    defaultDur: 8,
    hasEndFrame: true,
    maxRefs: 4,
    generateAudio: false,
  }),
  orVideo("seedance-2.5-flash", "Seedance 2.5 Flash", "bytedance/seedance-2.5-flash", {
    resolutions: ["480p", "720p"],
    defaultRes: "720p",
    minDur: 4,
    maxDur: 30,
    defaultDur: 8,
    hasEndFrame: true,
    maxRefs: 4,
    generateAudio: false,
  }),
  orVideo("seedance-2.0", "Seedance 2.0", "bytedance/seedance-2.0", {
    resolutions: ["480p", "720p", "1080p", "4K"],
    defaultRes: "1080p",
    minDur: 4,
    maxDur: 15,
    defaultDur: 8,
    hasEndFrame: true,
    maxRefs: 4,
    generateAudio: false,
  }),
  orVideo("wan-3-prime", "Wan 3.0 Prime", "alibaba/wan-3.0-prime", {
    resolutions: ["480p", "720p", "1080p"],
    defaultRes: "1080p",
    minDur: 2,
    maxDur: 30,
    defaultDur: 5,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("wan-3", "Wan 3.0", "alibaba/wan-3.0", {
    resolutions: ["480p", "720p", "1080p"],
    defaultRes: "1080p",
    minDur: 2,
    maxDur: 30,
    defaultDur: 5,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("happy-horse-1.1", "HappyHorse 1.1", "alibaba/happyhorse-1.1", {
    resolutions: ["720p", "1080p"],
    defaultRes: "1080p",
    minDur: 3,
    maxDur: 15,
    defaultDur: 5,
  }),
  orVideo("minimax-hailuo-2.3", "Hailuo 2.3", "minimax/hailuo-2.3", {
    resolutions: ["1080p"],
    defaultRes: "1080p",
    minDur: 6,
    maxDur: 10,
    defaultDur: 6,
    stepDur: 4,
  }),
  orVideo("minimax-h3", "Hailuo 3 Max", "minimax/hailuo-3-max", {
    resolutions: ["480p", "768p"],
    defaultRes: "768p",
    minDur: 5,
    maxDur: 15,
    defaultDur: 8,
  }),
  orVideo("flux-3.1-video", "FLUX 3.1 Video", "black-forest-labs/flux-3-1-video", {
    resolutions: ["720p", "1080p", "2K", "4K"],
    defaultRes: "1080p",
    minDur: 5,
    maxDur: 20,
    defaultDur: 5,
  }),
  orVideo("grok-imagine-video-1.5", "Grok Video 1.5", "x-ai/grok-imagine-video-1.5", {
    resolutions: ["480p", "720p", "1080p"],
    defaultRes: "1080p",
    minDur: 1,
    maxDur: 15,
    defaultDur: 8,
    hasEndFrame: true,
    generateAudio: false,
  }),
  orVideo("grok-imagine-video-1.5-lite", "Grok Video 1.5 Lite", "x-ai/grok-imagine-video-1.5-lite", {
    resolutions: ["480p", "720p", "1080p"],
    defaultRes: "1080p",
    minDur: 1,
    maxDur: 15,
    defaultDur: 8,
    generateAudio: false,
  }),
  orVideo("runway-gen-4.5", "Runway Gen-4.5", "runway/gen-4.5", {
    resolutions: ["720p"],
    defaultRes: "720p",
    minDur: 2,
    maxDur: 10,
    defaultDur: 5,
  }),

  // --- Image Models (Verified live on OpenRouter /api/v1/images) ---
  orImage("seedream-5.5", "Seedream 5.5", "bytedance-seed/seedream-5-5", {
    resolutions: ["1K", "1.5K", "2K"],
    maxRefs: 10,
  }),
  orImage("seedream-5.0-flash", "Seedream 5.0 Flash", "bytedance-seed/seedream-5-0-flash", {
    resolutions: ["1K", "1.5K", "2K"],
    maxRefs: 10,
  }),
  orImage("nano-banana-3", "Nano Banana 3", "google/gemini-nano-banana-3", {
    resolutions: ["1K", "2K"],
    maxRefs: 6,
  }),
  orImage("flux-3.1-image", "FLUX 3.1 Image", "black-forest-labs/flux-3-1-image", {
    resolutions: ["1K", "2K"],
    maxRefs: 4,
  }),
  orImage("flux-3-image", "FLUX 3 Image", "black-forest-labs/flux-3-image", {
    resolutions: ["1K", "2K"],
    maxRefs: 4,
  }),
  orImage("minimax-h3-image", "MiniMax H3 Image", "minimax/minimax-h3-image", {
    resolutions: ["1K", "2K"],
    maxRefs: 4,
  }),
  orImage("gpt-image-2.6", "GPT Image 2.6", "openai/gpt-image-2.6-sunburst", {
    resolutions: ["1K", "2K"],
    maxRefs: 4,
  }),
  orImage("recraft-4.1", "Recraft 4.1", "recraft/recraft-v4.1-flash-v2", {
    resolutions: ["1K", "2K"],
    maxRefs: 2,
  }),
  orImage("qwen-image-2.1", "Qwen Image 2.1 Pro", "qwen/qwen-image-2.1-pro", {
    resolutions: ["1K", "2K"],
    maxRefs: 4,
  }),
];
