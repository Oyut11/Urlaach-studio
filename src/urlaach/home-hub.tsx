"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { MODELS, getModel, parseSettings } from "@/generation/catalog";
import {
  buildDurationSwitchPatch,
  getVideoDurationChoices,
} from "@/generation/catalog/openrouter-models";
import { ACCEPT_UPLOAD_ATTR } from "@/generation/file-safety";
import { estimateGenerationCostUsd, formatUsd } from "@/generation/pricing";
import { useActive } from "@/generation/stores/active";
import { useAgentHandoff } from "@/generation/stores/handoff";
import { useImageMedia, useVideoMedia } from "@/generation/stores/media";
import { useActiveProject, useProjects, type ContentFormat } from "@/generation/stores/projects";
import { useImagePrompt, useVideoPrompt } from "@/generation/stores/prompt";
import { useSettings } from "@/generation/stores/settings";
import { useWorkspace, type StudioSection } from "@/generation/stores/workspace";
import { uploadMedia, type UploadScanPhase } from "@/generation/upload";
import { useLocale, useT } from "@/i18n";

import { ModelPopover } from "./model-popover";

type HeroMode = "director" | "chat" | "video" | "image";
type ToolCategory = "ads" | "anime" | "short_video" | "product_video" | "explainer";

type CategoryWorkflowCard = {
  id: string;
  category: ToolCategory;
  titleMn: string;
  titleEn: string;
  descMn: string;
  descEn: string;
  badgeMn?: string;
  badgeEn?: string;
  format: ContentFormat;
  aspectRatio: string;
  targetSection: StudioSection;
  seedPromptMn: string;
  seedPromptEn: string;
  accent: string;
  image: string;
};

const CATEGORY_CARDS: readonly CategoryWorkflowCard[] = [
  // 1. Сурталчилгаа
  {
    id: "ad-brand",
    category: "ads",
    titleMn: "Брэндийн реклам найруулах",
    titleEn: "Direct a Brand Commercial",
    descMn: "Үндсэн санаанаас эхлээд үзэгдэл, дуу хоолой, эцсийн видео хүртэл.",
    descEn: "From single idea to timed shots, Mongolian voice, and final master.",
    badgeMn: "Шинэ",
    badgeEn: "New",
    format: "brand_ad",
    aspectRatio: "16:9",
    targetSection: "canvas",
    seedPromptMn: "12 секундийн дулаан гэрэлтүүлэгтэй брэндийн богино сурталчилгаа найруулъя.",
    seedPromptEn: "Direct a 12-second warm-lit brand commercial.",
    accent: "linear-gradient(135deg, #3b1019, #0e0a0d)",
    image: "/home-templates/ad-brand.jpg",
  },
  {
    id: "ad-social",
    category: "ads",
    titleMn: "Хурдан борлуулалтын ролик",
    titleEn: "High-Conversion Promo Spot",
    descMn: "Эхний 2 секундэд анхаарал татах сурталчилгааны босоо бичлэг.",
    descEn: "Vertical scroll-stopping promo with crisp Mongolian subtitles.",
    format: "commercial_ad",
    aspectRatio: "9:16",
    targetSection: "video",
    seedPromptMn: "Эхний хоёр секундэд анхаарал татах шинэ бүтээгдэхүүний босоо реклам.",
    seedPromptEn: "Vertical promo video with an instant 2-second hook.",
    accent: "linear-gradient(135deg, #47121e, #120b0f)",
    image: "/home-templates/ad-social.jpg",
  },
  {
    id: "ad-voice",
    category: "ads",
    titleMn: "Рекламын монгол дуу оруулалт",
    titleEn: "Mongolian Ad Voice-Over",
    descMn: "Дуут Лаб халх дуудлагын хамгаалалттай 15 жүжигчнээс сонгоно.",
    descEn: "Choose from 15 Khalkha voice actors with Duut Lab phonetic rules.",
    format: "commercial_ad",
    aspectRatio: "16:9",
    targetSection: "audio",
    seedPromptMn: "Өглөө бүрийг шинэ эрч хүчээр эхлүүлээрэй.",
    seedPromptEn: "Start every morning with fresh energy.",
    accent: "linear-gradient(135deg, #2e1945, #0e0a14)",
    image: "/home-templates/ad-voice.jpg",
  },
  {
    id: "ad-poster",
    category: "ads",
    titleMn: "Сурталчилгааны гол зураг ба постер",
    titleEn: "Campaign Hero Keyframe & Poster",
    descMn: "Брэнд өнгө төрхтэй өндөр нарийвчлалтай гол зураг бэлдэнэ.",
    descEn: "Create crisp hero frames and campaign posters.",
    format: "brand_ad",
    aspectRatio: "4:5",
    targetSection: "image",
    seedPromptMn: "Тансаг студийн гэрэлтүүлэгтэй брэндийн гол зураг, цэвэр зохиомж.",
    seedPromptEn: "Luxury studio-lit brand hero keyframe with clean composition.",
    accent: "linear-gradient(135deg, #3f131d, #0f0a0c)",
    image: "/home-templates/ad-poster.jpg",
  },

  // 2. Анимэ
  {
    id: "anime-short",
    category: "anime",
    titleMn: "Анимэ богино кино найруулах",
    titleEn: "Direct an Anime Short",
    descMn: "Дүрээ нэг удаа хадгалаад үзэгдэл бүрт ижил төрхтэй бүтээнэ.",
    descEn: "Lock character appearance across every shot on the Guided Canvas.",
    badgeMn: "Түгээмэл",
    badgeEn: "Popular",
    format: "short_animation",
    aspectRatio: "16:9",
    targetSection: "canvas",
    seedPromptMn: "Нар жаргах Улаанбаатарын гудамжинд уулзаж буй хоёр залуугийн анимэ богино кино.",
    seedPromptEn: "Anime short film of two characters meeting at sunset.",
    accent: "linear-gradient(135deg, #35111b, #0d0a0e)",
    image: "/home-templates/anime-short.jpg",
  },
  {
    id: "anime-char",
    category: "anime",
    titleMn: "Анимэ дүр бүтээх (@Дүр)",
    titleEn: "Create Anime Character (@Handle)",
    descMn: "Дүрийн төрх, хувцас, дуу хоолойг бүх үзэгдэлд тогтвортой хадгална.",
    descEn: "Save character sheets and voice profiles for consistent scenes.",
    format: "short_animation",
    aspectRatio: "16:9",
    targetSection: "characters",
    seedPromptMn: "Анимэ хэв маягийн гол дүр, тод харц, дулаан палитр.",
    seedPromptEn: "Stylized anime lead character sheet.",
    accent: "linear-gradient(135deg, #36194a, #100a17)",
    image: "/home-templates/anime-char.jpg",
  },
  {
    id: "anime-clip",
    category: "anime",
    titleMn: "Эхний зургаас анимэ хөдөлгөөн",
    titleEn: "Animate Keyframe to Anime Clip",
    descMn: "Зургаа оруулаад салхи, гэрэл, камерын зөөлөн хөдөлгөөн нэмнэ.",
    descEn: "Turn an illustration into smooth anime motion with First/Last frames.",
    format: "short_animation",
    aspectRatio: "16:9",
    targetSection: "video",
    seedPromptMn: "Зөөлөн салхинд үс нь хийсэж гэрэл тусах анимэ хөдөлгөөнт хэсэг.",
    seedPromptEn: "Gentle wind and sunset light animation.",
    accent: "linear-gradient(135deg, #4a1420, #110a0d)",
    image: "/home-templates/anime-clip.jpg",
  },
  {
    id: "anime-voice",
    category: "anime",
    titleMn: "Дүрийн монгол дуу оруулалт",
    titleEn: "Anime Character Voice Acting",
    descMn: "Шивнээ, баяр, гуниг зэрэг 10 сэтгэл хөдлөлийн горимоор уншуулна.",
    descEn: "Synthesize expressive character dialogue in 10 acting states.",
    format: "short_animation",
    aspectRatio: "16:9",
    targetSection: "audio",
    seedPromptMn: "Чи энд ирнэ гэж би мэдэж байлаа.",
    seedPromptEn: "I knew you would come here.",
    accent: "linear-gradient(135deg, #2c1018, #0c090c)",
    image: "/home-templates/anime-voice.jpg",
  },

  // 3. Богино бичлэг
  {
    id: "short-reel",
    category: "short_video",
    titleMn: "Сошиал рийл ба ТикТок (9:16)",
    titleEn: "Social Reel & TikTok (9:16)",
    descMn: "Босоо хэмжээтэй, монгол хадмалтай хурдан хэмнэлтэй бичлэг.",
    descEn: "Vertical 9:16 short with crisp Mongolian subtitles.",
    badgeMn: "Хурдан",
    badgeEn: "Fast",
    format: "social_content",
    aspectRatio: "9:16",
    targetSection: "canvas",
    seedPromptMn: "10 секундийн босоо сошиал рийл, хурдан хэмнэлтэй, тод хадмалтай.",
    seedPromptEn: "10-second vertical social reel with crisp subtitles.",
    accent: "linear-gradient(135deg, #42121e, #100a0e)",
    image: "/home-templates/short-reel.jpg",
  },
  {
    id: "short-microdrama",
    category: "short_video",
    titleMn: "Микродрама цуврал анги",
    titleEn: "Microdrama Vertical Episode",
    descMn: "Сэтгэл хөдөлгөм эргэлттэй 9:16 босоо драмын үзэгдлүүд.",
    descEn: "Serialized 9:16 drama scenes with consistent cast.",
    format: "microdrama",
    aspectRatio: "9:16",
    targetSection: "canvas",
    seedPromptMn: "Оройн хотын гэрэлтэй гудамжинд өрнөх 15 секундийн микродрама анги.",
    seedPromptEn: "15-second vertical city night microdrama episode.",
    accent: "linear-gradient(135deg, #4f1523, #130b0f)",
    image: "/home-templates/short-microdrama.jpg",
  },
  {
    id: "short-ugc",
    category: "short_video",
    titleMn: "Гар утасны мэт амьд бичлэг",
    titleEn: "Authentic Handheld UGC Clip",
    descMn: "Энгийн, дотно өнгө аястай богино танилцуулга.",
    descEn: "Natural creator-style handheld short video.",
    format: "ugc",
    aspectRatio: "9:16",
    targetSection: "video",
    seedPromptMn: "Гар утсаар авсан мэт байгалийн гэрэлтэй дотно богино бичлэг.",
    seedPromptEn: "Natural daylight creator handheld clip.",
    accent: "linear-gradient(135deg, #24132b, #0c0910)",
    image: "/home-templates/short-ugc.jpg",
  },
  {
    id: "short-film",
    category: "short_video",
    titleMn: "Уран сайхны богино кино",
    titleEn: "Cinematic Short Film",
    descMn: "Киноны өнгө төрх, өгүүлэмж, хөгжмийн тэнцвэртэй богино бүтээл.",
    descEn: "Atmospheric short film with balanced audio mastering.",
    format: "short_film",
    aspectRatio: "16:9",
    targetSection: "canvas",
    seedPromptMn: "Өглөөний манан дунд эхлэх уран сайхны богино кино.",
    seedPromptEn: "Cinematic short film opening in morning mist.",
    accent: "linear-gradient(135deg, #32101a, #0c0a0d)",
    image: "/home-templates/short-film.jpg",
  },

  // 4. Бараа бүтээгдэхүүн бичлэг
  {
    id: "prod-hero",
    category: "product_video",
    titleMn: "Барааны 360° танилцуулга клип",
    titleEn: "Product Showcase Hero Clip",
    descMn: "Бүтээгдэхүүний зургаа оруулаад тойрон эргэх тансаг дүрс бэлдэнэ.",
    descEn: "Upload a product photo and render a smooth studio orbit clip.",
    badgeMn: "Шилдэг",
    badgeEn: "Top",
    format: "commercial_ad",
    aspectRatio: "9:16",
    targetSection: "video",
    seedPromptMn: "Бүтээгдэхүүнийг зөөлөн студийн гэрлээр тойрон харуулах ойрын дүрс.",
    seedPromptEn: "Smooth studio orbit product showcase close-up.",
    accent: "linear-gradient(135deg, #3e121e, #0e0a0d)",
    image: "/home-templates/prod-hero.jpg",
  },
  {
    id: "prod-studio",
    category: "product_video",
    titleMn: "Барааны цэвэр студи зураг",
    titleEn: "Clean Studio Product Photo",
    descMn: "Дэлгүүр, сошиал хуудсанд шууд оруулах өнгө гэрэл сайтай зураг.",
    descEn: "Studio-lit product photography ready for storefronts.",
    format: "brand_ad",
    aspectRatio: "1:1",
    targetSection: "image",
    seedPromptMn: "Байгалийн сүүдэр, цэвэр дэвсгэртэй бүтээгдэхүүний студийн зураг.",
    seedPromptEn: "Clean editorial studio product shot with natural shadows.",
    accent: "linear-gradient(135deg, #2e111a, #0d0a0d)",
    image: "/home-templates/prod-studio.jpg",
  },
  {
    id: "prod-story",
    category: "product_video",
    titleMn: "Хэрэглээг харуулсан 3 үзэгдэл",
    titleEn: "3-Shot Product Usage Story",
    descMn: "Асуудал → Бүтээгдэхүүний хэрэглээ → Үр дүн гэсэн бэлэн дараалал.",
    descEn: "Problem → Usage → Result storyboard ready on Canvas.",
    format: "commercial_ad",
    aspectRatio: "9:16",
    targetSection: "canvas",
    seedPromptMn: "Өдөр тутмын хэрэглээ ба бодит үр дүнг харуулсан 3 үзэгдэлтэй барааны бичлэг.",
    seedPromptEn: "3-shot product demonstration video.",
    accent: "linear-gradient(135deg, #451320, #110a0e)",
    image: "/home-templates/prod-story.jpg",
  },
  {
    id: "prod-brandkit",
    category: "product_video",
    titleMn: "Бараа ба брэнд сан (@Брэнд)",
    titleEn: "Product & Brand Asset Kit",
    descMn: "Бүтээгдэхүүний зураг, логогоо хадгалж бүх бичлэгт ижил ашиглана.",
    descEn: "Save product plates and logos for consistent commercial shoots.",
    format: "brand_ad",
    aspectRatio: "16:9",
    targetSection: "characters",
    seedPromptMn: "Брэндийн үндсэн бүтээгдэхүүн ба савлагааны лавлах зураг.",
    seedPromptEn: "Core product packaging reference asset.",
    accent: "linear-gradient(135deg, #2b1840, #0d0a14)",
    image: "/home-templates/prod-brandkit.jpg",
  },

  // 5. Тайлбарт бичлэг
  {
    id: "exp-walkthrough",
    category: "explainer",
    titleMn: "Үйлчилгээний тайлбарт видео",
    titleEn: "Service & App Explainer",
    descMn: "Ойлгомжтой алхмууд, монгол тайлбар дуу, тод хадмалтай видео.",
    descEn: "Clear step-by-step explainer with Mongolian narration and subtitles.",
    badgeMn: "Ойлгомжтой",
    badgeEn: "Clear",
    format: "explainer",
    aspectRatio: "16:9",
    targetSection: "canvas",
    seedPromptMn: "Шинэ үйлчилгээг 3 энгийн алхмаар ойлгомжтой тайлбарлах 15 секундийн бичлэг.",
    seedPromptEn: "15-second 3-step service explainer video.",
    accent: "linear-gradient(135deg, #39111c, #0d0a0d)",
    image: "/home-templates/exp-walkthrough.jpg",
  },
  {
    id: "exp-voice",
    category: "explainer",
    titleMn: "Тайлбар унших дуу хоолой",
    titleEn: "Explainer Narration Voice",
    descMn: "Тайван, тод дуудлагатай хөтлөгчийн хоолой бэлдэнэ.",
    descEn: "Generate calm, articulate Mongolian narrator voiceover.",
    format: "explainer",
    aspectRatio: "16:9",
    targetSection: "audio",
    seedPromptMn: "Энэ богино заавраар бид танд гурван энгийн алхмыг танилцуулъя.",
    seedPromptEn: "In this short walkthrough we will show three simple steps.",
    accent: "linear-gradient(135deg, #481320, #120a0e)",
    image: "/home-templates/exp-voice.jpg",
  },
  {
    id: "exp-chat",
    category: "explainer",
    titleMn: "Зохиол, тайлбар бичвэр хамт бичих",
    titleEn: "Co-Write Explainer Script",
    descMn: "Чат туслахтай ярилцаад энгийн, ойлгомжтой монгол зохиол гаргана.",
    descEn: "Brainstorm and polish clear narration lines in Chat Mode.",
    format: "explainer",
    aspectRatio: "16:9",
    targetSection: "chat",
    seedPromptMn: "Манай үйлчилгээний давуу талыг энгийн, ойлгомжтой монгол хэлээр 30 секундийн зохиол болгож өгөөч.",
    seedPromptEn: "Write a clear 30-second explainer script.",
    accent: "linear-gradient(135deg, #311746, #0f0a15)",
    image: "/home-templates/exp-chat.jpg",
  },
  {
    id: "exp-visual",
    category: "explainer",
    titleMn: "Тайлбар зураг ба схем дүрслэл",
    titleEn: "Explainer Visual Illustration",
    descMn: "Ойлгоход хялбар цэвэр график болон тайлбар зураг бэлдэнэ.",
    descEn: "Generate clean explanatory visuals and slides.",
    format: "explainer",
    aspectRatio: "16:9",
    targetSection: "image",
    seedPromptMn: "Цэвэр орчин үеийн хэв маягтай үйлчилгээний тайлбар зураг.",
    seedPromptEn: "Clean modern explainer illustration.",
    accent: "linear-gradient(135deg, #33111c, #0d0a0e)",
    image: "/home-templates/exp-visual.jpg",
  },
];

const QUICK_PRESETS = {
  director: [
    {
      labelMn: "Анимэ богино кино",
      labelEn: "Anime short film",
      promptMn: "Нар жаргах Улаанбаатарын гудамжинд уулзаж буй хоёр дүрийн 15 секундийн анимэ богино кино. Зөөлөн дулаан гэрэл, амьд монгол яриатай.",
      promptEn: "15-second anime short film of two characters meeting at sunset, warm lighting, natural dialogue.",
      format: "short_animation" as ContentFormat,
    },
    {
      labelMn: "Брэндийн реклам",
      labelEn: "Brand commercial",
      promptMn: "Өглөөний кофены дулаан уур амьсгалыг харуулсан 12 секундийн брэндийн богино реклам. 3 үзэгдэл, тод монгол хадмалтай.",
      promptEn: "12-second warm morning coffee brand commercial in 3 shots.",
      format: "brand_ad" as ContentFormat,
    },
    {
      labelMn: "Микродрама анги",
      labelEn: "Microdrama episode",
      promptMn: "9:16 босоо хэмжээтэй, гэнэтийн эргэлттэй 15 секундийн микродрама анги. Тогтвортой дүр, монгол дуу хоолойтой.",
      promptEn: "9:16 vertical 15-second microdrama episode with a twist.",
      format: "microdrama" as ContentFormat,
    },
  ],
  directorMore: [
    {
      labelMn: "Барааны танилцуулга",
      labelEn: "Product showcase ad",
      promptMn: "Шинэ бүтээгдэхүүний давуу талыг 3 үзэгдлээр тод харуулах 12 секундийн реклам.",
      promptEn: "12-second 3-shot product showcase ad.",
      format: "commercial_ad" as ContentFormat,
    },
    {
      labelMn: "Тайлбарт бичлэг",
      labelEn: "Explainer video",
      promptMn: "Шинэ апп болон үйлчилгээг 3 энгийн алхмаар тайлбарлах 15 секундийн тайлбарт бичлэг.",
      promptEn: "15-second 3-step app explainer video.",
      format: "explainer" as ContentFormat,
    },
    {
      labelMn: "Сошиал рийл",
      labelEn: "Social reel",
      promptMn: "Анхаарал шууд татах 10 секундийн босоо сошиал рийл.",
      promptEn: "10-second vertical social reel.",
      format: "social_content" as ContentFormat,
    },
  ],
  chat: [
    {
      labelMn: "Бүтээгдэхүүний реклам бичих",
      labelEn: "Write product ad",
      promptMn: "Манай шинэ бүтээгдэхүүнд зориулсан 12 секундийн рекламны зохиол, хадмал бичиж өгөөч.",
      promptEn: "Write a 12-second product ad script and subtitles.",
      format: "commercial_ad" as ContentFormat,
    },
    {
      labelMn: "Киноны зурагт хуудас",
      labelEn: "Design film poster",
      promptMn: "Богино киноны зурагт хуудасны гэрэлтүүлэг, зохиомжийн санаа гаргаж өгөөч.",
      promptEn:
        "Plan an original film poster with core concept, verbatim title lock, visual materiality, expressive typography, and lighting.",
      format: "short_film" as ContentFormat,
    },
    {
      labelMn: "Монгол хадмал зөөллөх",
      labelEn: "Polish Mongolian subtitles",
      promptMn: "Дараах ярианы бичвэрийг амьд, байгалийн монгол хэллэгтэй болгож засаж өгөөч.",
      promptEn: "Rewrite this script into natural spoken Mongolian.",
      format: "explainer" as ContentFormat,
    },
  ],
};

function Ic({ d, size = 14 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

const DIRECTOR_DURATIONS = [
  { sec: 15, labelMn: "15с", labelEn: "15s" },
  { sec: 30, labelMn: "30с", labelEn: "30s" },
  { sec: 60, labelMn: "1 мин", labelEn: "1 min" },
  { sec: 180, labelMn: "3 мин", labelEn: "3 min" },
  { sec: 300, labelMn: "5 мин", labelEn: "5 min" },
  { sec: 600, labelMn: "10 мин", labelEn: "10 min" },
] as const;

export function HomeHub({
  busy,
  directing,
  onStartDirector,
  onStartChat,
  onGenerateMedia,
  onScanStatus,
}: {
  busy: boolean;
  directing: boolean;
  onStartDirector: (
    prompt: string,
    format?: ContentFormat,
    options?: { targetDuration?: number; uploadedScript?: string },
  ) => Promise<void>;
  onStartChat: (
    prompt: string,
    options?: { attachmentName?: string; attachmentText?: string },
  ) => void;
  onGenerateMedia: (surface: "image" | "video") => void;
  onScanStatus: (phase: UploadScanPhase) => void;
}) {
  const t = useT();
  const locale = useLocale((s) => s.locale);
  const mn = locale === "mn";

  const homeTab = useWorkspace((s) => s.homeTab);
  const setHomeTab = useWorkspace((s) => s.setHomeTab);
  const agentMode = useWorkspace((s) => s.agentMode);
  const setAgentMode = useWorkspace((s) => s.setAgentMode);
  const runMode = useWorkspace((s) => s.runMode);
  const setRunMode = useWorkspace((s) => s.setRunMode);
  const setSection = useWorkspace((s) => s.setSection);

  const project = useActiveProject();
  const updateActiveProject = useProjects((s) => s.updateActiveProject);

  const activeSurface = useActive((s) => s.surface);
  const modelId = useActive((s) => s.model);
  const setModel = useActive((s) => s.setModel);
  const batch = useActive((s) => s.batch);

  const imgPrompt = useImagePrompt((s) => s.text);
  const setImgPrompt = useImagePrompt((s) => s.setText);
  const vidPrompt = useVideoPrompt((s) => s.text);
  const setVidPrompt = useVideoPrompt((s) => s.setText);

  const imgMedia = useImageMedia((s) => s.items);
  const addImgMedia = useImageMedia((s) => s.add);
  const removeImgMedia = useImageMedia((s) => s.remove);
  const vidMedia = useVideoMedia((s) => s.items);
  const addVidMedia = useVideoMedia((s) => s.add);
  const removeVidMedia = useVideoMedia((s) => s.remove);

  const rawSettings = useSettings((s) => s.byModel[modelId]);
  const setSetting = useSettings((s) => s.set);

  const [heroMode, setHeroMode] = useState<HeroMode>(agentMode);
  const [agentText, setAgentText] = useState("");

  useEffect(() => {
    setHeroMode((prev) => (prev === "chat" || prev === "director" ? agentMode : prev));
  }, [agentMode]);
  const [activeCategory, setActiveCategory] = useState<ToolCategory>("ads");
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [runMenuOpen, setRunMenuOpen] = useState(false);
  const [durationMenuOpen, setDurationMenuOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [directorDuration, setDirectorDuration] = useState<number>(
    project.targetDuration >= 15 ? project.targetDuration : 15,
  );
  const [attachedScript, setAttachedScript] = useState<{ name: string; text: string } | null>(null);

  const localUploadRef = useRef<HTMLInputElement>(null);
  const firstFrameRef = useRef<HTMLInputElement>(null);
  const lastFrameRef = useRef<HTMLInputElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const isVideoMode = heroMode === "video";
  const isImageMode = heroMode === "image";
  const isMediaMode = isVideoMode || isImageMode;

  const activePrompt = isVideoMode ? vidPrompt : isImageMode ? imgPrompt : agentText;
  const setActivePrompt = (val: string) => {
    if (isVideoMode) setVidPrompt(val);
    else if (isImageMode) setImgPrompt(val);
    else setAgentText(val);
  };

  const currentModel = getModel(modelId);
  const resolvedSettings = useMemo(
    () => parseSettings(currentModel, rawSettings ?? {}),
    [currentModel, rawSettings],
  );
  const estCost = useMemo(
    () => (isMediaMode ? estimateGenerationCostUsd(modelId, resolvedSettings, batch) : null),
    [isMediaMode, modelId, resolvedSettings, batch],
  );

  const startFrame = vidMedia.find((m) => m.role === "start");
  const endFrame = vidMedia.find((m) => m.role === "end");

  function switchHeroMode(next: HeroMode) {
    setHeroMode(next);
    setModeMenuOpen(false);
    if (next === "director" || next === "chat") {
      setAgentMode(next);
    } else {
      if (activeSurface !== next) {
        const first = MODELS.find((m) => m.surface === next);
        if (first) setModel(first.id);
      }
    }
  }

  async function handleFrameUpload(file: File, role: "start" | "end" | "reference") {
    try {
      const uploaded = await uploadMedia(file, { onScanStatus });
      if (uploaded.category === "document") {
        const text = uploaded.extractedText?.trim() || "";
        setAttachedScript({ name: file.name, text });
        if (text && !activePrompt.trim()) {
          setActivePrompt(text.slice(0, 600));
        }
        return;
      }
      if (isVideoMode) {
        const existing = vidMedia.find((m) => m.role === role);
        if (existing) removeVidMedia(existing.id);
        addVidMedia({ id: `${role}-${Date.now().toString(36)}`, url: uploaded.url, role });
      } else {
        addImgMedia({ id: `ref-${Date.now().toString(36)}`, url: uploaded.url, role: "reference" });
      }
    } catch {
      // Blocked/error surfaced cleanly via scan banner
    }
  }

  function swapFirstLastFrames() {
    if (!startFrame && !endFrame) return;
    const sUrl = startFrame?.url;
    const eUrl = endFrame?.url;
    if (startFrame) removeVidMedia(startFrame.id);
    if (endFrame) removeVidMedia(endFrame.id);
    if (eUrl) addVidMedia({ id: `start-${Date.now().toString(36)}`, url: eUrl, role: "start" });
    if (sUrl) addVidMedia({ id: `end-${Date.now().toString(36)}`, url: sUrl, role: "end" });
  }

  function startVoiceDictation() {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = mn ? "mn-MN" : "en-US";
      rec.interimResults = false;
      setListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setActivePrompt(activePrompt.trim() ? `${activePrompt.trim()} ${transcript}` : transcript);
        }
      };
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  }

  async function handleSubmit() {
    const clean = activePrompt.trim() || attachedScript?.text.slice(0, 600).trim() || "";
    if (!clean) return;
    if (heroMode === "director") {
      const script = attachedScript?.text || undefined;
      setAgentText("");
      setAttachedScript(null);
      await onStartDirector(clean, project.format, {
        targetDuration: directorDuration,
        uploadedScript: script,
      });
      return;
    }
    if (heroMode === "chat") {
      const attachment = attachedScript
        ? { attachmentName: attachedScript.name, attachmentText: attachedScript.text }
        : undefined;
      setAgentText("");
      setAttachedScript(null);
      onStartChat(clean, attachment);
      return;
    }
    if (heroMode === "video") {
      onGenerateMedia("video");
      return;
    }
    onGenerateMedia("image");
  }

  function defaultDurationForCard(card: CategoryWorkflowCard): number {
    switch (card.format) {
      case "short_animation":
      case "short_film":
      case "microdrama":
        return 60;
      case "explainer":
      case "brand_ad":
        return 30;
      default:
        return 15;
    }
  }

  function launchCategoryCard(card: CategoryWorkflowCard) {
    const seed = mn ? card.seedPromptMn : card.seedPromptEn;
    const title = mn ? card.titleMn : card.titleEn;
    const suggestedDurationSec = defaultDurationForCard(card);
    // Do not overwrite an existing project's concept/format/aspectRatio when simply
    // opening a template in Director Mode; Director Mode creates a new project on submit
    // if the active project already has work.
    useAgentHandoff.getState().commitDirectorHandoff({
      fromSessionId: `home-card-${card.id}`,
      sessionTitle: title,
      briefSummary: seed,
      suggestedDurationSec,
      suggestedFormat: card.format,
      transcript: [],
      handedOffAt: Date.now(),
    });
    useWorkspace.getState().openDirectorBrief();
  }

  const categories: Array<{ id: ToolCategory; label: string }> = [
    { id: "ads", label: t.hub.catAds },
    { id: "anime", label: t.hub.catAnime },
    { id: "short_video", label: t.hub.catShortVideo },
    { id: "product_video", label: t.hub.catProductVideo },
    { id: "explainer", label: t.hub.catExplainer },
  ];

  const visibleCategoryCards = useMemo(
    () => CATEGORY_CARDS.filter((c) => c.category === activeCategory),
    [activeCategory],
  );

  const quickRailCards = useMemo(
    () => CATEGORY_CARDS.filter((_, idx) => idx % 2 === 0).slice(0, 8),
    [],
  );

  const aspectField = currentModel.settings.aspectRatio;
  const resField = currentModel.settings.resolution;
  const durField = currentModel.settings.duration;
  const settingsSummary = [
    resolvedSettings.resolution ? String(resolvedSettings.resolution) : null,
    resolvedSettings.duration ? `${String(resolvedSettings.duration)}${mn ? "с" : "s"}` : null,
    resolvedSettings.aspectRatio ? String(resolvedSettings.aspectRatio) : null,
    `${batch}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const modeLabel =
    heroMode === "director"
      ? t.hub.modeDirector
      : heroMode === "chat"
        ? t.hub.modeChat
        : heroMode === "video"
          ? t.hub.modeVideo
          : t.hub.modeImage;

  return (
    <div className="kl-home">
      {/* Kling-style Ambient Cinema Aurora Hero */}
      <div className="kl-hero">
        <div className="kl-hero-brand">{t.brand}</div>
        <div className="kl-hero-sub">{t.hub.heroSubhead}</div>
        <h2 className="kl-hero-title">
          {homeTab === "agents" ? t.hub.heroAgentsTitle : t.hub.heroToolsTitle}
        </h2>

        {/* OpenArt Agents / Tools Segmented Switch */}
        <div className="kl-hub-switch" role="tablist" aria-label="Home mode">
          <button
            type="button"
            role="tab"
            aria-selected={homeTab === "agents"}
            className="kl-hub-tab"
            data-active={homeTab === "agents"}
            onClick={() => setHomeTab("agents")}
          >
            <Ic d="m12 3 1.8 5.6a2 2 0 0 0 1.3 1.3L21 12l-5.9 2a2 2 0 0 0-1.3 1.3L12 21l-1.8-5.7a2 2 0 0 0-1.3-1.3L3 12l5.9-2a2 2 0 0 0 1.3-1.3z" size={14} />
            <span>{t.hub.tabAgents}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={homeTab === "tools"}
            className="kl-hub-tab"
            data-active={homeTab === "tools"}
            onClick={() => setHomeTab("tools")}
          >
            <Ic d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" size={14} />
            <span>{t.hub.tabTools}</span>
          </button>
        </div>

        {homeTab === "agents" ? (
          <>
            {/* Kling Frosted Obsidian Central Composer */}
            <div className="kl-composer" data-tour="composer">
              {/* Top Media Drop Row: First/Last Frame (Video), or attached thumbs/script when present */}
              {(isVideoMode || imgMedia.length > 0 || Boolean(attachedScript) || Boolean(activePrompt.trim())) && (
                <div className="kl-composer-top">
                  {isVideoMode ? (
                    <div className="kl-frame-pair">
                      <input
                        ref={firstFrameRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) void handleFrameUpload(f, "start");
                        }}
                      />
                      <button
                        type="button"
                        className="kl-frame-slot"
                        data-filled={Boolean(startFrame)}
                        onClick={() => firstFrameRef.current?.click()}
                      >
                        {startFrame ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={startFrame.url} alt={t.hub.firstFrame} width={80} height={64} />
                        ) : (
                          <>
                            <Ic d="M12 5v14M5 12h14" size={15} />
                            <span>{t.hub.firstFrame}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="kl-swap-btn"
                        aria-label={t.hub.swapFrames}
                        title={t.hub.swapFrames}
                        onClick={swapFirstLastFrames}
                      >
                        <Ic d="M7 16 3 12l4-4M17 8l4 4-4 4M3 12h18" size={13} />
                      </button>

                      <input
                        ref={lastFrameRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) void handleFrameUpload(f, "end");
                        }}
                      />
                      <button
                        type="button"
                        className="kl-frame-slot"
                        data-filled={Boolean(endFrame)}
                        onClick={() => lastFrameRef.current?.click()}
                      >
                        {endFrame ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={endFrame.url} alt={t.hub.lastFrame} width={80} height={64} />
                        ) : (
                          <>
                            <Ic d="M12 5v14M5 12h14" size={15} />
                            <span>{t.hub.lastFrame}</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="kl-ref-row">
                      {imgMedia.slice(0, 3).map((item) => (
                        <div key={item.id} className="kl-ref-thumb">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.url} alt="Reference" width={52} height={52} />
                          <button
                            type="button"
                            className="kl-ref-x"
                            aria-label="Remove reference"
                            onClick={() => removeImgMedia(item.id)}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      {attachedScript && (
                        <div className="kl-script-chip" title={attachedScript.name}>
                          <span className="kl-script-badge">{t.chapters.scriptAttached}</span>
                          <span className="kl-script-name">{attachedScript.name}</span>
                          <button
                            type="button"
                            className="kl-icon-ghost"
                            aria-label="Remove script"
                            onClick={() => setAttachedScript(null)}
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activePrompt.trim() && (
                    <button
                      type="button"
                      className="kl-icon-ghost"
                      aria-label={t.hub.resetPrompt}
                      title={t.hub.resetPrompt}
                      onClick={() => setActivePrompt("")}
                    >
                      <Ic d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" size={14} />
                    </button>
                  )}
                </div>
              )}

              {/* Prompt Textarea */}
              <textarea
                rows={3}
                className="kl-prompt-area"
                aria-label="Prompt"
                placeholder={
                  heroMode === "director"
                    ? t.hub.promptPlaceholderDirector
                    : heroMode === "chat"
                      ? t.hub.promptPlaceholderChat
                      : t.hub.promptPlaceholderTool
                }
                value={activePrompt}
                onChange={(e) => setActivePrompt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    void handleSubmit();
                  }
                }}
              />

              {/* Bottom Pill Control Bar */}
              <div className="kl-composer-bar">
                <div className="kl-bar-left">
                  {/* Mode Selector */}
                  <div className="kl-pop-wrap">
                    <button
                      type="button"
                      className="kl-pill-btn"
                      onClick={() => {
                        setRunMenuOpen(false);
                        setSettingsOpen(false);
                        setModeMenuOpen((v) => !v);
                      }}
                    >
                      <Ic d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" size={13} />
                      <span>{modeLabel}</span>
                      <Ic d="m6 9 6 6 6-6" size={12} />
                    </button>
                    {modeMenuOpen && (
                      <div className="kl-menu-pop kl-menu-wide">
                        {(
                          [
                            { id: "director", label: t.hub.modeDirector, desc: t.hub.modeDirectorDesc },
                            { id: "chat", label: t.hub.modeChat, desc: t.hub.modeChatDesc },
                            { id: "video", label: t.hub.modeVideo, desc: t.hub.modeVideoDesc },
                            { id: "image", label: t.hub.modeImage, desc: t.hub.modeImageDesc },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className="kl-menu-item kl-menu-stack"
                            data-selected={heroMode === opt.id}
                            onClick={() => switchHeroMode(opt.id)}
                          >
                            <span className="kl-menu-title">{opt.label}</span>
                            <span className="kl-menu-desc">{opt.desc}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Kling Rich Model Picker Popover (Video / Image modes) */}
                  {isMediaMode && (
                    <ModelPopover
                      surface={heroMode}
                      modelId={modelId}
                      onSelect={(id) => setModel(id)}
                      direction="down"
                    />
                  )}

                  {/* Compact Settings Pill (Video / Image modes) */}
                  {isMediaMode && (
                    <div className="kl-pop-wrap">
                      <button
                        type="button"
                        className="kl-pill-btn"
                        onClick={() => setSettingsOpen((v) => !v)}
                      >
                        <Ic d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" size={12} />
                        <span className="cm-mono">{settingsSummary || "Auto"}</span>
                        <Ic d="m6 9 6 6 6-6" size={12} />
                      </button>
                      {settingsOpen && (
                        <div className="kl-menu-pop kl-settings-pop">
                          {aspectField?.type === "enum" && (
                            <div className="kl-set-group">
                              <span className="kl-set-lbl">{t.brief.aspectRatio}</span>
                              <div className="kl-set-chips">
                                {aspectField.values.map((val) => (
                                  <button
                                    key={val}
                                    type="button"
                                    className="kl-chip"
                                    data-active={resolvedSettings.aspectRatio === val}
                                    onClick={() => setSetting(modelId, { aspectRatio: val })}
                                  >
                                    {val}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {resField?.type === "enum" && (
                            <div className="kl-set-group">
                              <span className="kl-set-lbl">{mn ? "Нягтаршил" : "Resolution"}</span>
                              <div className="kl-set-chips">
                                {resField.values.map((val) => (
                                  <button
                                    key={val}
                                    type="button"
                                    className="kl-chip"
                                    data-active={resolvedSettings.resolution === val}
                                    onClick={() => setSetting(modelId, { resolution: val })}
                                  >
                                    {val}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                          {durField?.type === "range" && (
                            <div className="kl-set-group">
                              <span className="kl-set-lbl">{t.brief.targetDuration}</span>
                              <div className="kl-set-chips">
                                {getVideoDurationChoices(modelId).map((choice) => (
                                  <button
                                    key={choice.seconds}
                                    type="button"
                                    className="kl-chip"
                                    data-active={
                                      choice.supported && resolvedSettings.duration === choice.seconds
                                    }
                                    title={
                                      choice.switchToModel
                                        ? `${choice.seconds}${mn ? "с" : "s"} → ${choice.switchToModel.label}`
                                        : undefined
                                    }
                                    onClick={() => {
                                      if (choice.supported) {
                                        setSetting(modelId, { duration: choice.seconds });
                                      } else if (choice.switchToModel) {
                                        const tid = choice.switchToModel.id;
                                        setModel(tid);
                                        setSetting(
                                          tid,
                                          buildDurationSwitchPatch(tid, choice.seconds, resolvedSettings),
                                        );
                                      }
                                    }}
                                  >
                                    {choice.seconds}
                                    {mn ? "с" : "s"}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Director Target Duration Pill (15s .. 10 min; >= 2 min activates Chapter Mode) */}
                  {heroMode === "director" && (
                    <div className="kl-pop-wrap">
                      <button
                        type="button"
                        className="kl-pill-btn"
                        data-chapter={directorDuration >= 120}
                        onClick={() => {
                          setModeMenuOpen(false);
                          setRunMenuOpen(false);
                          setDurationMenuOpen((v) => !v);
                        }}
                      >
                        <Ic d="M12 6v6l4 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z" size={12} />
                        <span className="cm-mono">
                          {DIRECTOR_DURATIONS.find((d) => d.sec === directorDuration)?.[
                            mn ? "labelMn" : "labelEn"
                          ] ?? `${directorDuration}${mn ? "с" : "s"}`}
                        </span>
                        {directorDuration >= 120 && (
                          <span className="kl-pill-tag">{t.chapters.modeLabel}</span>
                        )}
                        <Ic d="m6 9 6 6 6-6" size={12} />
                      </button>
                      {durationMenuOpen && (
                        <div className="kl-menu-pop kl-settings-pop">
                          <div className="kl-set-group">
                            <span className="kl-set-lbl">{t.chapters.durationLabel}</span>
                            <div className="kl-set-chips">
                              {DIRECTOR_DURATIONS.map((opt) => (
                                <button
                                  key={opt.sec}
                                  type="button"
                                  className="kl-chip"
                                  data-active={directorDuration === opt.sec}
                                  onClick={() => {
                                    setDirectorDuration(opt.sec);
                                    updateActiveProject({ targetDuration: opt.sec });
                                    setDurationMenuOpen(false);
                                  }}
                                >
                                  {mn ? opt.labelMn : opt.labelEn}
                                </button>
                              ))}
                            </div>
                            <span className="kl-menu-desc" style={{ marginTop: 4 }}>
                              {t.chapters.chapterModeHint}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* OpenArt "Ask first" Approval Gate Pill (Agent modes) */}
                  {!isMediaMode && (
                    <div className="kl-pop-wrap">
                      <button
                        type="button"
                        className="kl-pill-btn"
                        onClick={() => {
                          setModeMenuOpen(false);
                          setDurationMenuOpen(false);
                          setRunMenuOpen((v) => !v);
                        }}
                      >
                        <span>{runMode === "ask" ? t.hub.runAsk : t.hub.runDirect}</span>
                        <Ic d="m6 9 6 6 6-6" size={12} />
                      </button>
                      {runMenuOpen && (
                        <div className="kl-menu-pop kl-menu-wide">
                          <button
                            type="button"
                            className="kl-menu-item kl-menu-stack"
                            data-selected={runMode === "ask"}
                            onClick={() => {
                              setRunMode("ask");
                              setRunMenuOpen(false);
                            }}
                          >
                            <span className="kl-menu-title">{t.hub.runAsk}</span>
                            <span className="kl-menu-desc">{t.hub.runAskDesc}</span>
                          </button>
                          <button
                            type="button"
                            className="kl-menu-item kl-menu-stack"
                            data-selected={runMode === "direct"}
                            onClick={() => {
                              setRunMode("direct");
                              setRunMenuOpen(false);
                            }}
                          >
                            <span className="kl-menu-title">{t.hub.runDirect}</span>
                            <span className="kl-menu-desc">{t.hub.runDirectDesc}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reference file button placed inline in the bottom toolbar row */}
                  {!isVideoMode && (
                    <div className="kl-pop-wrap">
                      <input
                        ref={localUploadRef}
                        type="file"
                        accept={ACCEPT_UPLOAD_ATTR}
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = "";
                          if (f) void handleFrameUpload(f, "reference");
                        }}
                      />
                      <button
                        type="button"
                        className="kl-pill-btn"
                        onClick={() => {
                          setModeMenuOpen(false);
                          setRunMenuOpen(false);
                          setSettingsOpen(false);
                          setAttachMenuOpen((v) => !v);
                        }}
                      >
                        <Ic d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" size={13} />
                        <span>{t.hub.attachRef}</span>
                      </button>
                      {attachMenuOpen && (
                        <div className="kl-menu-pop">
                          <button
                            type="button"
                            className="kl-menu-item"
                            onClick={() => {
                              setAttachMenuOpen(false);
                              localUploadRef.current?.click();
                            }}
                          >
                            <span>{t.hub.uploadLocal}</span>
                          </button>
                          <button
                            type="button"
                            className="kl-menu-item"
                            onClick={() => {
                              setAttachMenuOpen(false);
                              setSection("characters");
                            }}
                          >
                            <span>{t.hub.uploadAssets}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="kl-bar-right">
                  <button
                    type="button"
                    className="kl-mic-btn"
                    data-listening={listening}
                    aria-label={t.hub.voiceInput}
                    title={t.hub.voiceInput}
                    onClick={startVoiceDictation}
                  >
                    <Ic d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" size={15} />
                  </button>

                  {/* Kling Signature Electric Lime CTA */}
                  <button
                    type="button"
                    className="kl-generate-cta"
                    disabled={(!activePrompt.trim() && !attachedScript?.text) || busy || directing}
                    onClick={() => void handleSubmit()}
                  >
                    {estCost !== null && (
                      <span className="kl-cta-cost cm-mono">{formatUsd(estCost)}</span>
                    )}
                    <span>
                      {directing
                        ? t.hub.planningNow
                        : heroMode === "director"
                          ? t.hub.startDirecting
                          : t.hub.generateNow}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* OpenArt Mode-Aware Preset Pills */}
            <div className="kl-preset-row">
              {(heroMode === "chat" ? QUICK_PRESETS.chat : QUICK_PRESETS.director).map((p) => (
                <button
                  key={p.labelEn}
                  type="button"
                  className="kl-preset-pill"
                  onClick={() => {
                    setActivePrompt(mn ? p.promptMn : p.promptEn);
                  }}
                >
                  {mn ? p.labelMn : p.labelEn}
                </button>
              ))}

              {heroMode !== "chat" && (
                <div className="kl-pop-wrap">
                  <button
                    type="button"
                    className="kl-preset-pill"
                    onClick={() => setMoreOpen((v) => !v)}
                  >
                    {t.hub.morePresets} ▾
                  </button>
                  {moreOpen && (
                    <div className="kl-menu-pop">
                      {QUICK_PRESETS.directorMore.map((p) => (
                        <button
                          key={p.labelEn}
                          type="button"
                          className="kl-menu-item"
                          onClick={() => {
                            setActivePrompt(mn ? p.promptMn : p.promptEn);
                            setMoreOpen(false);
                          }}
                        >
                          {mn ? p.labelMn : p.labelEn}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Kling-style Horizontal Visual Showcase Rail */}
            <section className="kl-rail-section" aria-label={t.hub.directTemplatesTitle}>
              <div className="kl-rail-head">
                <h3 className="kl-rail-title">{t.hub.directTemplatesTitle}</h3>
                <div className="kl-rail-arrows">
                  <button
                    type="button"
                    className="kl-arrow-btn"
                    aria-label="Scroll left"
                    onClick={() => railRef.current?.scrollBy({ left: -320, behavior: "smooth" })}
                  >
                    <Ic d="m15 18-6-6 6-6" size={14} />
                  </button>
                  <button
                    type="button"
                    className="kl-arrow-btn"
                    aria-label="Scroll right"
                    onClick={() => railRef.current?.scrollBy({ left: 320, behavior: "smooth" })}
                  >
                    <Ic d="m9 18 6-6-6-6" size={14} />
                  </button>
                </div>
              </div>

              <div className="kl-card-rail" ref={railRef}>
                {quickRailCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="kl-showcase-card"
                    onClick={() => launchCategoryCard(card)}
                  >
                    <div className="kl-showcase-art" style={{ background: card.accent }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.image}
                        alt={mn ? card.titleMn : card.titleEn}
                        className="kl-showcase-img"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="kl-showcase-scrim" aria-hidden="true" />
                      {(mn ? card.badgeMn : card.badgeEn) && (
                        <span className="kl-showcase-badge">
                          {mn ? card.badgeMn : card.badgeEn}
                        </span>
                      )}
                      <span className="kl-showcase-ratio cm-mono">{card.aspectRatio}</span>
                    </div>
                    <div className="kl-showcase-body">
                      <div className="kl-showcase-title">{mn ? card.titleMn : card.titleEn}</div>
                      <div className="kl-showcase-desc">{mn ? card.descMn : card.descEn}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* OpenArt Tools View with Sir's Exact 5 Mongolian Category Tabs */
          <div className="kl-tools-hub">
            <div className="kl-cat-tabs" role="tablist" aria-label="Tool categories">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat.id}
                  className="kl-cat-tab"
                  data-active={activeCategory === cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="kl-tools-grid">
              {visibleCategoryCards.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="kl-tool-card"
                  onClick={() => launchCategoryCard(card)}
                >
                  <div className="kl-tool-thumb" style={{ background: card.accent }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={card.image}
                      alt={mn ? card.titleMn : card.titleEn}
                      className="kl-showcase-img"
                      loading="lazy"
                      decoding="async"
                    />
                    <div className="kl-showcase-scrim" aria-hidden="true" />
                    <span className="kl-showcase-ratio cm-mono">{card.aspectRatio}</span>
                  </div>
                  <div className="kl-tool-meta">
                    <div className="kl-tool-title-row">
                      <span className="kl-tool-title">{mn ? card.titleMn : card.titleEn}</span>
                      {(mn ? card.badgeMn : card.badgeEn) && (
                        <span className="kl-tool-new">{mn ? card.badgeMn : card.badgeEn}</span>
                      )}
                    </div>
                    <p className="kl-tool-desc">{mn ? card.descMn : card.descEn}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
