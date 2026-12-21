import {
  DEFAULT_TTS_MODEL_ID,
  TTS_MODELS,
  getTTSModel,
  type TTSModelOption,
} from "@/audio/tts-models";
import { estimateGenerationCostUsd } from "@/generation/pricing";
import { OPENROUTER_MODELS } from "./openrouter-models";

export { DEFAULT_TTS_MODEL_ID, TTS_MODELS, getTTSModel, type TTSModelOption };

export type AgentModelEntry = {
  /** Exact OpenRouter model identifier sent upstream (verified live against /api/v1/models). */
  id: string;
  /** Real-time non-batch twin used strictly if an interactive endpoint rejects `:batch`. */
  realtimeFallbackId?: string;
  label: string;
  provider: string;
  /** Pure, natural Mongolian description explaining what this agent excels at. */
  descMn: string;
  descEn: string;
  /** Short pure-Mongolian capability tag. */
  tagMn: string;
  tagEn: string;
  contextLength: number;
  supportsTools: boolean;
  isBatch: boolean;
  /** Verified OpenRouter USD pricing per 1M tokens. */
  inputPerM: number;
  outputPerM: number;
  cacheReadPerM: number;
};

/**
 * Verified live OpenRouter Lead-Agent models (queried 2026-12-20, all 1M+ context,
 * tools: true, native prompt-caching supported).
 */
export const AGENT_MODELS: readonly AgentModelEntry[] = [
  {
    id: "openai/gpt-6-luna",
    label: "GPT-6 Luna",
    provider: "OpenAI",
    descMn: "Хурдан, маш хэмнэлттэй өдөр тутмын туслах. Монгол ярианы өнгө аясыг сайн ойлгож, шуурхай хариулна.",
    descEn: "Fast, ultra-affordable everyday Lead Agent with strong Mongolian fluency.",
    tagMn: "Үндсэн · Хэмнэлттэй",
    tagEn: "Default · Fast",
    contextLength: 1_050_000,
    supportsTools: true,
    isBatch: false,
    inputPerM: 0.1,
    outputPerM: 0.5,
    cacheReadPerM: 0.01,
  },
  {
    id: "openai/gpt-6.1-terra-pro:batch",
    realtimeFallbackId: "openai/gpt-6.1-terra-pro",
    label: "GPT-6.1 Terra Pro",
    provider: "OpenAI",
    descMn: "Нарийн зохиол, олон бүлэгт киноны төлөвлөлт, гүн сэтгэлгээнд зориулсан өндөр чадвартай найруулагч.",
    descEn: "Deep reasoning director model for multi-chapter scripts and complex orchestration.",
    tagMn: "Гүн найруулга · Багц",
    tagEn: "Pro · Batch",
    contextLength: 1_050_000,
    supportsTools: true,
    isBatch: true,
    inputPerM: 0.5,
    outputPerM: 2.5,
    cacheReadPerM: 0.025,
  },
  {
    id: "google/gemini-4-hydrogen:batch",
    realtimeFallbackId: "google/gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "Google",
    descMn: "Хүчтэй олон хэлний ойлголттой, урт зохиолыг бүрэн уншиж найруулахад шилдэг загвар.",
    descEn: "High-depth multimodal orchestrator built for long scripts and nuanced Mongolian.",
    tagMn: "Урт зохиол · Багц",
    tagEn: "Deep · Batch",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: true,
    inputPerM: 0.75,
    outputPerM: 3.75,
    cacheReadPerM: 0.037,
  },
  {
    id: "xiaomi/mimo-v2.6-flash",
    label: "MiMo V2.6 Flash",
    provider: "Xiaomi",
    descMn: "Хамгийн бага кэш өртөгтэй хурдан туслах. Богино санаа, хадмал засах, давтан ажиллахад тохиромжтой.",
    descEn: "Lowest cache-read cost fast assistant for quick iterations and subtitle edits.",
    tagMn: "Хамгийн хямд кэш",
    tagEn: "Ultra-low cache",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: false,
    inputPerM: 0.14,
    outputPerM: 0.28,
    cacheReadPerM: 0.003,
  },
  {
    id: "xiaomi/mimo-v2.6-pro",
    label: "MiMo V2.6 Pro",
    provider: "Xiaomi",
    descMn: "Үнэ болон чанарын гайхалтай тэнцвэртэй загвар. Үзэгдлийн дэлгэрэнгүй зураглал, дүр бүтээхэд сайн.",
    descEn: "High value reasoning model with ultra-low cache reads for detailed scene design.",
    tagMn: "Тэнцвэртэй · Хүчтэй",
    tagEn: "Balanced Pro",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: false,
    inputPerM: 0.435,
    outputPerM: 0.87,
    cacheReadPerM: 0.004,
  },
  {
    id: "deepseek/deepseek-v4.1-flash",
    label: "DeepSeek V4.1 Flash",
    provider: "DeepSeek",
    descMn: "Хамгийн хэмнэлттэй оролт өртөгтэй, зохиолын бүтэц, дараалал гаргахдаа хурдан загвар.",
    descEn: "Ultra-low input cost fast planner ideal for shot breakdowns and structured JSON.",
    tagMn: "Шуурхай · Хямд",
    tagEn: "Budget Fast",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: false,
    inputPerM: 0.05,
    outputPerM: 0.48,
    cacheReadPerM: 0.018,
  },
  {
    id: "google/gemini-3.8-flash:batch",
    realtimeFallbackId: "google/gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    provider: "Google",
    descMn: "Хурдан бөгөөд монгол хэлний зөв, уян хатан найруулгатай өргөн хэрэглээний загвар.",
    descEn: "Agile, fluent Mongolian writer and planner with strong 1M context handling.",
    tagMn: "Уян хатан · Багц",
    tagEn: "Agile · Batch",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: true,
    inputPerM: 0.375,
    outputPerM: 1.875,
    cacheReadPerM: 0.037,
  },
  {
    id: "meta/muse-spark-1.3",
    label: "Muse Spark 1.3",
    provider: "Meta",
    descMn: "Уран бүтээлийн шинэлэг санаа, рекламны сонирхолтой өгүүлэмж, сэтгэл татам эхлэл боловсруулахад сайн.",
    descEn: "Creative storytelling specialist for fresh ad concepts, hooks, and visual mood.",
    tagMn: "Бүтээлч санаа",
    tagEn: "Creative",
    contextLength: 1_048_576,
    supportsTools: true,
    isBatch: false,
    inputPerM: 1.25,
    outputPerM: 4.25,
    cacheReadPerM: 0.15,
  },
];

export const DEFAULT_AGENT_MODEL_ID = "openai/gpt-6-luna";

const AGENT_MODEL_MAP = new Map(AGENT_MODELS.map((m) => [m.id, m]));

export function getAgentModel(id?: string | null): AgentModelEntry {
  if (id && AGENT_MODEL_MAP.has(id)) return AGENT_MODEL_MAP.get(id)!;
  return AGENT_MODEL_MAP.get(DEFAULT_AGENT_MODEL_ID)!;
}

export function isAllowedAgentModel(id: unknown): id is string {
  return typeof id === "string" && AGENT_MODEL_MAP.has(id);
}

/**
 * Structured proposal returned by the Lead Agent BEFORE invoking any image, video,
 * or TTS subagent model, so the user explicitly reads each option and grants permission.
 */
export type ModelProposalOption = {
  modelId: string;
  label: string;
  bestForMn: string;
  bestForEn: string;
  maxDurationSec?: number;
  resolution: string;
  estCostUsd: number;
  recommended?: boolean;
  ttsProvider?: "openrouter" | "elevenlabs";
  ttsModel?: string;
};

export type ModelProposal = {
  kind: "image" | "video" | "tts";
  reasonMn: string;
  reasonEn: string;
  targetDurationSec?: number;
  promptDraft?: string;
  options: ModelProposalOption[];
};

const IMAGE_BLURBS: Readonly<Record<string, { mn: string; en: string }>> = {
  "seedream-5.5": {
    mn: "Дүрийн царай, хувцас, орчны нарийн чанарыг хамгийн тогтвортой барина. Олон лавлах зурагтай ажиллахад шилдэг.",
    en: "Best overall consistency for characters, wardrobe, and multi-reference plates.",
  },
  "seedream-5.0-flash": {
    mn: "Маш хурдан, бага өртөгтэй. Гол зургийн анхны хувилбар олноор туршиж үзэхэд тохиромжтой.",
    en: "Fast, low-cost drafts for testing composition before final renders.",
  },
  "nano-banana-3": {
    mn: "Өнгө, гэрэлтүүлэг, бодит зураглалын мэдрэмж сайтай. Сурталчилгаа, постерт тохирно.",
    en: "Sharp commercial lighting and natural photo realism for posters and keyframes.",
  },
  "flux-3.1-image": {
    mn: "Өндөр нарийвчлалтай, киноны кадр шиг гүн өнгө, бүтэц гаргадаг.",
    en: "High-detail cinematic textures and refined editorial framing.",
  },
};

const VIDEO_BLURBS: Readonly<Record<string, { mn: string; en: string }>> = {
  "seedance-2.5": {
    mn: "4–30 секунд хүртэл урт хөдөлгөөн, олон лавлах зураг барьдаг. 10–15 секундийн үзэгдэлд хамгийн найдвартай.",
    en: "Supports 4–30s clips and multi-reference continuity — ideal for 10–15s shots.",
  },
  "veo-3.1-lite": {
    mn: "Хамгийн хэмнэлттэй киноны дүрслэл. 4–8 секундийн богино, цэвэр хөдөлгөөнт үзэгдэлд тохиромжтой.",
    en: "Most affordable clean cinema motion for 4–8s clips.",
  },
  "wan-3": {
    mn: "2–30 секунд хүртэл урт үргэлжлэх, зөөлөн камерын хөдөлгөөнтэй. Өртөг болон чанар сайн тэнцвэртэй.",
    en: "Flexible 2–30s duration with smooth camera work and strong value.",
  },
  "grok-imagine-video-1.5": {
    mn: "1–15 секунд, хурц гэрэлтүүлэг, эрч хүчтэй динамик хөдөлгөөнд сайн.",
    en: "Dynamic 1–15s motion with punchy commercial lighting.",
  },
};

/**
 * Builds grounded, cost-accurate model permission options straight from the live studio
 * catalog (`OPENROUTER_MODELS` + `pricing.ts`) so estimates are never hallucinated by the LLM.
 */
export function buildGroundedModelProposal(params: {
  kind: "image" | "video" | "tts";
  targetDurationSec?: number;
  promptDraft?: string;
  reasonMn?: string;
  reasonEn?: string;
}): ModelProposal {
  const { kind, promptDraft } = params;
  const dur = Math.max(4, Math.min(30, Math.round(params.targetDurationSec ?? 8)));

  if (kind === "tts") {
    const options: ModelProposalOption[] = TTS_MODELS.map((m) => ({
      modelId: m.id,
      label: `${m.label} · ${m.tagEn}`,
      bestForMn: m.descMn,
      bestForEn: m.descEn,
      resolution: "48kHz WAV",
      estCostUsd: m.provider === "elevenlabs" ? 0.04 : m.id.includes("lite") ? 0.008 : 0.015,
      recommended: m.recommended,
      ttsProvider: m.provider,
      ttsModel: m.id,
    }));
    return {
      kind: "tts",
      reasonMn:
        params.reasonMn ||
        "Яриа (дуу хоолой) үүсгэхийн өмнө ямар дуу хоолойн хиймэл оюун ухааны загвар ашиглах, эсвэл дуу хоолойгүй үргэлжлүүлэхээ сонгож зөвшөөрнө үү.",
      reasonEn:
        params.reasonEn ||
        "Before synthesizing speech, please choose and approve which TTS AI model to use — or skip voiceover.",
      options,
    };
  }

  if (kind === "image") {
    const ids = ["seedream-5.5", "nano-banana-3", "flux-3.1-image", "seedream-5.0-flash"];
    const options: ModelProposalOption[] = ids.flatMap((id) => {
      const m = OPENROUTER_MODELS.find((x) => x.id === id);
      if (!m) return [];
      const blurb = IMAGE_BLURBS[id] ?? { mn: m.label, en: m.label };
      const res = m.settings.resolution?.type === "enum" ? m.settings.resolution.default : "1K";
      return [
        {
          modelId: m.id,
          label: m.label,
          bestForMn: blurb.mn,
          bestForEn: blurb.en,
          resolution: res,
          estCostUsd: estimateGenerationCostUsd(m.id, { resolution: res }, 1),
          recommended: id === "seedream-5.5",
        },
      ];
    });
    return {
      kind: "image",
      reasonMn:
        params.reasonMn ||
        "Зураг үүсгэхийн өмнө аль загвараар ажиллахыг танаас асууж байна. Доорх загваруудаас сонгон зөвшөөрнө үү.",
      reasonEn:
        params.reasonEn ||
        "Before generating any image, please review and approve which image model to apply.",
      ...(promptDraft ? { promptDraft } : {}),
      options,
    };
  }

  // Filter video models honestly by requested duration so impossible models aren't recommended
  const candidateIds = ["seedance-2.5", "wan-3", "grok-imagine-video-1.5", "veo-3.1-lite"];
  const options: ModelProposalOption[] = candidateIds.flatMap((id) => {
    const m = OPENROUTER_MODELS.find((x) => x.id === id);
    const durField = m?.settings.duration;
    if (!m || !durField || durField.type !== "range") return [];
    const clampedDur = Math.max(durField.min, Math.min(durField.max, dur));
    const fitsTarget = dur <= durField.max;
    const blurb = VIDEO_BLURBS[id] ?? { mn: m.label, en: m.label };
    const res = m.settings.resolution?.type === "enum" ? m.settings.resolution.default : "1080p";
    return [
      {
        modelId: m.id,
        label: m.label,
        bestForMn: fitsTarget
          ? blurb.mn
          : `${blurb.mn} (Энэ загвар дээд тал нь ${durField.max} секунд хүртэл дэмжинэ.)`,
        bestForEn: fitsTarget
          ? blurb.en
          : `${blurb.en} (Max ${durField.max}s per clip.)`,
        maxDurationSec: durField.max,
        resolution: res,
        estCostUsd: estimateGenerationCostUsd(m.id, { duration: clampedDur, resolution: res }, 1),
        recommended: dur > 8 ? id === "seedance-2.5" : id === "veo-3.1-lite",
      },
    ];
  });

  return {
    kind: "video",
    reasonMn:
      params.reasonMn ||
      "Видео үүсгэхийн өмнө аль загвар ашиглахыг танаас заавал асууж зөвшөөрөл авна. Зөвхөн гол зургаа баталсны дараа эхлүүлнэ.",
    reasonEn:
      params.reasonEn ||
      "Before generating any video, please choose and approve which video model to run.",
    targetDurationSec: dur,
    ...(promptDraft ? { promptDraft } : {}),
    options,
  };
}
