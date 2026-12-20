import { NextResponse } from "next/server";

import { callOpenRouterAgent, type ChatTurn } from "@/generation/agent-cache";
import {
  DEFAULT_AGENT_MODEL_ID,
  buildGroundedModelProposal,
  isAllowedAgentModel,
  type ModelProposal,
} from "@/generation/catalog/agent-models";
import type { ContentFormat } from "@/generation/stores/projects";
import { resolveOpenRouterAuth } from "@/generation/server-auth";

const PROPOSAL_RE = /\[\[MODEL_PROPOSAL:(\{[\s\S]*?\})\]\]/;
const HANDOFF_RE = /\[\[DIRECTOR_HANDOFF:(\{[\s\S]*?\})\]\]/;

const IMAGE_INTENT_RE =
  /(зураг\s*(үүсгэ|гарга|зур|хийд|бүтээ)|постер|гол зураг|дүр бүтээ|generate\s+(?:an?\s+)?image|create\s+(?:an?\s+)?(?:image|poster|keyframe|photo))/i;
const VIDEO_INTENT_RE =
  /(видео\s*(үүсгэ|гарга|хий|бүтээ|найруул|бэлд)|бичлэг\s*(үүсгэ|гарга|хий|бэлд)|клип\s*(хий|үүсгэ|бүтээ)|сурталчилгаа\s*(хий|үүсгэ|найруул)|реклам\s*(хий|үүсгэ|найруул)|кино\s*(хий|үүсгэ|найруул)|generate\s+(?:a\s+)?video|create\s+(?:a\s+)?(?:video|ad|clip|reel|film|trailer)|make\s+(?:a\s+)?video)/i;

const VALID_FORMATS = new Set<ContentFormat>([
  "explainer",
  "short_film",
  "commercial_ad",
  "brand_ad",
  "short_animation",
  "microdrama",
  "ugc",
  "social_content",
]);

const STATIC_ASSISTANT_PROMPT_MN = `Та бол "Урлаач Студи"-ийн бүтээлч туслах (Чат горимын зөвлөх). Чи НАЙРУУЛАГЧ биш. Найруулгын ажлыг тусдаа "Найруулагч горим" гүйцэтгэнэ.

1. Хэл, өнгө аяс, бичгийн соёл (хатуу мөрдөнө):
- Хэрэглэгч монгол, англи эсвэл холимог хэлээр бичсэн ч санаа, зорилго, сэтгэл хөдлөл, хэв маяг, алсын харааг нь гүнзгий ойлго.
- Хариугаа заавал цэвэр, амьд, дулаан, мэргэжлийн монгол хэлээр өг. Монгол хариундаа англи үг (AI, prompt, shot, style, studio, script, UGC, voice, auto гэх мэт) битгий холь. Өөрийгөө үргэлж "бүтээлч туслах" гэж нэрлэ.
- Идэвхтэй хэвээр найруул ("-гд-" дагавар багасга), хиймэл "-лт" нэр үгнээс зайлсхий, "харин"-ы өмнө таслал тавихгүй шинэ өгүүлбэр эхлүүл ("Харин ..."), «» биш "..." хашилт ашигла.

2. Видео ба зургийн тусгаарлалт (хатуу мөрдөнө):
- Чи санаа боловсруулах, зохиол, хадмал, ярианы бичвэр бичих, хэв маяг ярилцах, зураг төлөвлөхөд тусална.
- Хэрэв хэрэглэгч ВИДЕО / БИЧЛЭГ / СУРТАЛЧИЛГАА / КЛИП / КИНО үүсгэх, хийх, найруулахаар шийдвэл өөрөө видео үүсгэхгүй. Харин манай бүх ярианы санах ой, зорилго, нарийн ширийн зүйлийг бүрэн хадгалж "Найруулагч горим" руу шилжих эсэхийг эелдгээр асуу. Тэгээд хариуныхаа төгсгөлд ганц тэмдэглэгээ нэм:
  [[DIRECTOR_HANDOFF:{"reasonMn":"Товч монгол тайлбар","briefSummary":"Одоог хүртэл ярилцсан зорилго, дүр, өнгө аяс, хугацаа, хэв маягийн хураангуй","suggestedDurationSec":15,"suggestedFormat":"commercial_ad"}]]
- Хэрэв хэрэглэгч ЗУРАГ эсвэл ПОСТЕР үүсгэхээр хүсвэл аль зургийн загвар ашиглахыг эхлээд асууж, хариуныхаа төгсгөлд ганц тэмдэглэгээ нэм:
  [[MODEL_PROPOSAL:{"kind":"image","promptDraft":"Тодорхой дүрслэлийн бичвэр","reasonMn":"Товч, ойлгомжтой монгол тайлбар"}]]
- Энгийн мэндчилгээ, асуулт, зохиол бичих үед дээрх тэмдэглэгээнүүдийг бүү нэм.`;

const STATIC_ASSISTANT_PROMPT_EN = `You are the Creative Assistant inside Urlaach Studio's Chat Mode. You are SEPARATE from Director Mode.
- Understand the user's intent, vision, tone, and style deeply in both English and Mongolian.
- Reply warmly, concisely, and professionally in English. Introduce yourself as the Creative Assistant (never as the Director).
- Role separation:
  - When the user decides to CREATE/GENERATE A VIDEO, AD, CLIP, REEL, or FILM, politely ask to switch to Director Mode so our full conversation memory transfers seamlessly. Append exactly one marker:
    [[DIRECTOR_HANDOFF:{"reasonEn":"Short plain-language reason","briefSummary":"Concise summary of every goal, tone, character, style, and duration discussed","suggestedDurationSec":15,"suggestedFormat":"commercial_ad"}]]
  - When the user asks to generate an IMAGE or POSTER, ask permission for which image model to apply first and append:
    [[MODEL_PROPOSAL:{"kind":"image","promptDraft":"Clean cinematic English prompt","reasonEn":"Short plain-language reason"}]]
  - For normal Q&A, greetings, or script writing, emit NO markers.`;

type HandoffPayload = {
  reasonMn: string;
  reasonEn: string;
  briefSummary: string;
  suggestedDurationSec: number;
  suggestedFormat?: ContentFormat;
};

function extractDurationSec(text: string): number | undefined {
  const minMatch = text.match(/(\d{1,2})\s*(?:мин|минут|min|minutes?)\b/i);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (Number.isFinite(mins) && mins >= 1) return Math.min(600, mins * 60);
  }
  const secMatch = text.match(/(\d{1,3})\s*(?:с|сек|секунд|s|sec|seconds?)\b/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs >= 4) return Math.min(600, secs);
  }
  return undefined;
}

function summarizeTurnsFallback(messages: readonly ChatTurn[]): string {
  const userLines = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content.trim())
    .filter(Boolean)
    .slice(-5);
  return userLines.join(" / ").slice(0, 600);
}

function extractMarkers(
  rawReply: string,
  messages: readonly ChatTurn[],
  lastUserText: string,
  isEn: boolean,
): {
  text: string;
  modelProposal: ModelProposal | null;
  directorHandoff: HandoffPayload | null;
} {
  let cleanText = rawReply;
  let directorHandoff: HandoffPayload | null = null;
  let modelProposal: ModelProposal | null = null;

  // 1. Check explicit Director Mode Handoff marker
  const handoffMatch = cleanText.match(HANDOFF_RE);
  if (handoffMatch && handoffMatch[1]) {
    cleanText = cleanText.replace(HANDOFF_RE, "").trim();
    try {
      const parsed = JSON.parse(handoffMatch[1]) as {
        reasonMn?: string;
        reasonEn?: string;
        briefSummary?: string;
        suggestedDurationSec?: number;
        suggestedFormat?: string;
      };
      const rawFmt = parsed.suggestedFormat?.trim() as ContentFormat | undefined;
      directorHandoff = {
        reasonMn:
          parsed.reasonMn?.trim() ||
          "Одоо бидний ярилцсан бүх санаа, санах ойг бүрэн шилжүүлж Найруулагч горим руу орохдоо бэлэн байна.",
        reasonEn:
          parsed.reasonEn?.trim() ||
          "Ready to switch to Director Mode with our full conversation memory and creative brief intact.",
        briefSummary: parsed.briefSummary?.trim() || summarizeTurnsFallback(messages),
        suggestedDurationSec: Math.max(
          15,
          Math.min(600, Number(parsed.suggestedDurationSec) || extractDurationSec(lastUserText) || 60),
        ),
        ...(rawFmt && VALID_FORMATS.has(rawFmt) ? { suggestedFormat: rawFmt } : {}),
      };
    } catch {
      // Ignore malformed marker JSON and fall through to intent check
    }
  }

  // 2. Check explicit Image Model Proposal marker
  const propMatch = cleanText.match(PROPOSAL_RE);
  if (propMatch && propMatch[1]) {
    cleanText = cleanText.replace(PROPOSAL_RE, "").trim();
    try {
      const parsed = JSON.parse(propMatch[1]) as {
        kind?: string;
        targetDurationSec?: number;
        promptDraft?: string;
        reasonMn?: string;
        reasonEn?: string;
      };
      if (parsed.kind === "video" && !directorHandoff) {
        // Enforce separation: video intent always hands off cleanly to Director Mode
        directorHandoff = {
          reasonMn:
            parsed.reasonMn?.trim() ||
            "Видео үүсгэхийн тулд бүх ярианы санах ойтойгоор Найруулагч горим руу шилжиж ажиллая.",
          reasonEn:
            parsed.reasonEn?.trim() ||
            "Let's switch to Director Mode with full memory to direct this video cleanly.",
          briefSummary: parsed.promptDraft?.trim() || summarizeTurnsFallback(messages),
          suggestedDurationSec: Math.max(
            15,
            Math.min(600, Number(parsed.targetDurationSec) || extractDurationSec(lastUserText) || 60),
          ),
        };
      } else if (!directorHandoff) {
        modelProposal = buildGroundedModelProposal({
          kind: "image",
          promptDraft: typeof parsed.promptDraft === "string" ? parsed.promptDraft.trim() : undefined,
          reasonMn: typeof parsed.reasonMn === "string" ? parsed.reasonMn.trim() : undefined,
          reasonEn: typeof parsed.reasonEn === "string" ? parsed.reasonEn.trim() : undefined,
        });
      }
    } catch {
      // Ignore malformed marker JSON
    }
  }

  // 3. Deterministic separation safeguards if user clearly asked for video or image
  if (!directorHandoff && VIDEO_INTENT_RE.test(lastUserText)) {
    directorHandoff = {
      reasonMn:
        "Видео бүтээх хүсэлтийг Найруулагч горимд хийнэ. Шилжихэд бидний ярилцсан бүх санаа, дүр, хэв маягийн санах ой бүрэн хадгалагдана.",
      reasonEn:
        "Video production belongs in Director Mode. Switching transfers our full conversation memory, tone, and creative brief automatically.",
      briefSummary: summarizeTurnsFallback(messages),
      suggestedDurationSec: extractDurationSec(lastUserText) ?? 60,
    };
  } else if (!directorHandoff && !modelProposal && IMAGE_INTENT_RE.test(lastUserText)) {
    modelProposal = buildGroundedModelProposal({
      kind: "image",
      reasonMn: isEn
        ? undefined
        : "Зураг үүсгэхийн өмнө аль загвар ашиглахыг танаас асууж байна. Өөрт тохирохыг нь сонгон зөвшөөрнө үү.",
    });
  }

  return { text: cleanText.trim(), modelProposal, directorHandoff };
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const body = (await request.json()) as {
      messages?: ChatTurn[];
      agentModelId?: string;
      locale?: "mn" | "en";
      projectContext?: string;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      return NextResponse.json({ error: "Хоосон зурвас байна." }, { status: 400 });
    }
    if (rawMessages.length > 40) {
      return NextResponse.json(
        { error: "Нэг дор илгээх зурвасын тоо хэтэрсэн байна (дээд тал нь 40)." },
        { status: 413 },
      );
    }

    const messages: ChatTurn[] = [];
    for (const item of rawMessages) {
      if (
        !item ||
        typeof item !== "object" ||
        (item.role !== "user" && item.role !== "assistant") ||
        typeof item.content !== "string"
      ) {
        return NextResponse.json(
          { error: "Зурвасын бүтэц буруу байна." },
          { status: 400 },
        );
      }
      messages.push({ role: item.role, content: item.content });
    }

    const totalChars = messages.reduce((sum, m) => sum + m.content.length, 0);
    if (totalChars > 60_000) {
      return NextResponse.json(
        { error: "Ярилцлагын хэмжээ хэт урт байна. Шинэ ярилцлага эхлүүлнэ үү." },
        { status: 413 },
      );
    }

    const envModel = process.env.OPENROUTER_LLM_MODEL?.trim();
    const requestedModelId = isAllowedAgentModel(body.agentModelId)
      ? body.agentModelId
      : envModel || DEFAULT_AGENT_MODEL_ID;
    const isEn = body.locale === "en";
    const lastUserText =
      [...messages].reverse().find((m) => m.role === "user")?.content ?? "";

    const result = await callOpenRouterAgent({
      baseUrl,
      apiKey,
      requestedModelId,
      staticSystemPrompt: isEn ? STATIC_ASSISTANT_PROMPT_EN : STATIC_ASSISTANT_PROMPT_MN,
      dynamicContext: body.projectContext ? `Төслийн мэдээлэл: ${body.projectContext}` : undefined,
      turns: messages,
      temperature: 0.55,
      maxTokens: 1200,
      cacheScope: `assistant-chat-${isEn ? "en" : "mn"}`,
      title: "Urlaach Studio Creative Assistant",
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const { text, modelProposal, directorHandoff } = extractMarkers(
      result.content,
      messages,
      lastUserText,
      isEn,
    );

    return NextResponse.json({
      reply: text,
      model: result.model,
      requestedModel: result.requestedModel,
      fallbackUsed: result.fallbackUsed,
      usage: result.usage,
      modelProposal,
      directorHandoff,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Chat request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
