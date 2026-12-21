import type { TTSProviderId } from "./tts-engine";

export type TTSModelOption = {
  id: string;
  provider: TTSProviderId;
  label: string;
  group: "gemini" | "openrouter" | "elevenlabs";
  tagMn: string;
  tagEn: string;
  descMn: string;
  descEn: string;
  estCostPerLineUsd: number;
  recommended?: boolean;
};

export const TTS_MODELS: readonly TTSModelOption[] = [
  {
    id: "google/gemini-3.8-flash-tts",
    provider: "openrouter",
    label: "Gemini 3.8 Flash",
    group: "gemini",
    tagMn: "Санал болгох",
    tagEn: "Recommended",
    descMn: "Хурдан, байгалийн Монгол дуудлага ба сэтгэл хөдлөлийн нарийн өнгө аястай.",
    descEn: "Fast, natural speech with expressive pacing and clear pronunciation.",
    estCostPerLineUsd: 0.015,
    recommended: true,
  },
  {
    id: "google/gemini-3.8-flash-lite-tts",
    provider: "openrouter",
    label: "Gemini 3.8 Flash Lite",
    group: "gemini",
    tagMn: "Хэмнэлттэй",
    tagEn: "Fast & Light",
    descMn: "Маш хурдан, бага өртөгтэй. Олон үзэгдлийн дууг турших, ноорогт тохиромжтой.",
    descEn: "Ultra-fast, low-cost drafts for batch dialogue testing.",
    estCostPerLineUsd: 0.008,
  },
  {
    id: "google/gemini-2.5-pro-preview-tts",
    provider: "openrouter",
    label: "Gemini 2.5 Pro",
    group: "gemini",
    tagMn: "Өндөр чанар",
    tagEn: "Studio Pro",
    descMn: "Кино, баримтат нэвтрүүлэг, урт өгүүлэмжийн гүн өнгө аяс, тэнцвэртэй хэмнэлтэй.",
    descEn: "Deep studio-grade narration and nuanced dramatic delivery.",
    estCostPerLineUsd: 0.025,
  },
  {
    id: "openai/gpt-audio-mini",
    provider: "openrouter",
    label: "GPT Audio Mini",
    group: "openrouter",
    tagMn: "Тогтвортой",
    tagEn: "Default",
    descMn: "Урлаач Студийн анхдагч тогтвортой ярианы загвар.",
    descEn: "Reliable built-in OpenRouter audio synthesis fallback.",
    estCostPerLineUsd: 0.015,
  },
  {
    id: "eleven_v4",
    provider: "elevenlabs",
    label: "ElevenLabs v4",
    group: "elevenlabs",
    tagMn: "Шинэ үе",
    tagEn: "Latest",
    descMn: "Амьсгал, интонац, хүний амьд хоолойн хамгийн бодит хувилбар.",
    descEn: "ElevenLabs flagship expressive voice generation.",
    estCostPerLineUsd: 0.04,
  },
  {
    id: "eleven_v3",
    provider: "elevenlabs",
    label: "ElevenLabs v3",
    group: "elevenlabs",
    tagMn: "Илэрхийлэлтэй",
    tagEn: "Expressive",
    descMn: "Жүжигчилсэн яриа, богино драм болон сэтгэл хөдлөлтэй хэсэгт тохиромжтой.",
    descEn: "Rich emotional range for dramatic scenes and character lines.",
    estCostPerLineUsd: 0.035,
  },
  {
    id: "eleven_multilingual_v2",
    provider: "elevenlabs",
    label: "ElevenLabs Multilingual v2",
    group: "elevenlabs",
    tagMn: "Олон хэл",
    tagEn: "Multilingual",
    descMn: "Олон хэлний тогтвортой дуудлага, сурталчилгаа болон танилцуулгад сайн.",
    descEn: "Stable multilingual narration for ads and explainers.",
    estCostPerLineUsd: 0.03,
  },
  {
    id: "eleven_flash_v2_5",
    provider: "elevenlabs",
    label: "ElevenLabs Flash v2.5",
    group: "elevenlabs",
    tagMn: "Маш хурдан",
    tagEn: "Low Latency",
    descMn: "Хамгийн бага хоцрогдолтой, хурдан хариу өгөх ярианы загвар.",
    descEn: "Ultra-low latency voice generation for rapid iteration.",
    estCostPerLineUsd: 0.02,
  },
];

export const DEFAULT_TTS_MODEL_ID = TTS_MODELS[0]!.id;

export function getTTSModel(id?: string | null): TTSModelOption {
  if (id) {
    const found = TTS_MODELS.find((m) => m.id === id);
    if (found) return found;
  }
  return TTS_MODELS[0]!;
}
