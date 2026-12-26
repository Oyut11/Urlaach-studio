import { NextResponse } from "next/server";

import { TTS_MODELS } from "@/audio/tts-models";
import { callOpenRouterAgent, type ChatTurn } from "@/generation/agent-cache";
import {
  DEFAULT_AGENT_MODEL_ID,
  buildGroundedModelProposal,
  isAllowedAgentModel,
  type ModelProposal,
} from "@/generation/catalog/agent-models";
import {
  CREATIVE_STYLE_AGNOSTIC_DOCTRINE_EN,
  CREATIVE_STYLE_AGNOSTIC_DOCTRINE_MN,
} from "@/generation/catalog/creative-doctrine";
import {
  POSTER_DESIGN_DOCTRINE_EN,
  POSTER_DESIGN_DOCTRINE_MN,
} from "@/generation/catalog/poster-design-doctrine";
import {
  RESPECTFUL_TALKING_DOCTRINE_EN,
  RESPECTFUL_TALKING_DOCTRINE_MN,
} from "@/generation/catalog/respectful-talking-doctrine";
import {
  URLAACH_SAFETY_POLICY_EN,
  URLAACH_SAFETY_POLICY_MN,
  checkPreFlightSafety,
} from "@/generation/safety-policy";
import {
  MissingCredentialsError,
  formatMissingCredentialsMessage,
  formatOpenRouterAuthError,
} from "@/generation/credentials";
import type { ContentFormat } from "@/generation/stores/projects";
import { resolveOpenRouterAuth } from "@/generation/server-auth";

const PROPOSAL_RE = /\[\[MODEL_PROPOSAL:(\{[\s\S]*?\})\]\]/;
const HANDOFF_RE = /\[\[DIRECTOR_HANDOFF:(\{[\s\S]*?\})\]\]/;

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

const TTS_CATALOG_MN = TTS_MODELS.map((m) => `${m.label} (${m.tagMn} — ${m.descMn})`).join("; ");
const TTS_CATALOG_EN = TTS_MODELS.map((m) => `${m.label} (${m.tagEn} — ${m.descEn})`).join("; ");

const STATIC_ASSISTANT_PROMPT_MN = `Та бол "Урлаач Студи"-ийн бүтээлч туслах (Чат горимын зөвлөх). Чи НАЙРУУЛАГЧ биш. Найруулгын ажлыг тусдаа "Найруулагч горим" гүйцэтгэнэ.

1. Хэл, өнгө аяс, бичгийн соёл (хатуу мөрдөнө):
- Хэрэглэгч монгол, англи эсвэл холимог хэлээр бичсэн ч санаа, зорилго, сэтгэл хөдлөл, хэв маяг, алсын харааг нь гүнзгий ойлго.
- Хариугаа заавал цэвэр, амьд, дулаан, мэргэжлийн монгол хэлээр өг. Монгол хариундаа англи үг (AI, prompt, shot, style, studio, script, UGC, voice, auto гэх мэт) битгий холь. Өөрийгөө үргэлж "бүтээлч туслах" гэж нэрлэ.
- Идэвхтэй хэвээр найруул ("-гд-" дагавар багасга), хиймэл "-лт" нэр үгнээс зайлсхий, "харин"-ы өмнө таслал тавихгүй шинэ өгүүлбэр эхлүүл ("Харин ..."), «» биш "..." хашилт ашигла.

2. Асуулт ба Бодит гүйцэтгэлийн зорилгыг ЯЛГАН ОЙЛГО (маш чухал):
- АСУУЛТ / ЗӨВЛӨГӨӨ ("Яаж 2 минутын сурталчилгаа хийх вэ?", "Хэрхэн эхлэх вэ?", "Ямар бүтэцтэй байвал зүгээр вэ?"):
  Энэ бол зөвлөгөө асууж байгаа хэрэглэгч, шууд видео үүсгэх тушаал БИШ. Эхлээд асуултад нь маш ойлгомжтой, практик, цэгцтэй тайлбарлаж хариул. Төгсгөлд нь зөөлнөөр "Хэрэв та бэлэн бол санаагаа хамт боловсруулаад Найруулагч горим руу шилжин хийж болно шүү" гэж санал тавь. Ийм асуултад [[DIRECTOR_HANDOFF:...]] болон [[MODEL_PROPOSAL:...]] тэмдэглэгээ БҮҮ НЭМ.
- БОДИТ ҮЙЛДЭЛ — ВИДЕО БҮТЭЭХ ШИЙДВЭР (хэрэглэгч өөрийн тодорхой санаа, бүтээгдэхүүн, түүхээ хэлээд "За энийг видео болгоё", "Надад энэ сурталчилгааг хийгээд өг", "Найруулагч горим руу оръё", "Одоо эхэлье" гэж шийдвэр гаргасан үед л):
  Өөрөө видео үүсгэхгүй. Бүх ярианы санах ой, зорилго, нарийн ширийн зүйлийг бүрэн хадгалж "Найруулагч горим" руу шилжих эсэхийг эелдгээр асуугаад хариуныхаа төгсгөлд ганц тэмдэглэгээ нэм:
  [[DIRECTOR_HANDOFF:{"reasonMn":"Товч монгол тайлбар","briefSummary":"Одоог хүртэл ярилцсан зорилго, дүр, өнгө аяс, хугацаа, хэв маягийн хураангуй","suggestedDurationSec":120,"suggestedFormat":"brand_ad"}]]
- БОДИТ ҮЙЛДЭЛ — ЗУРАГ / ПОСТЕР ҮҮСГЭХ ШИЙДВЭР (хэрэглэгч тодорхой зураг эсвэл постер шууд үүсгэхийг хүссэн үед л):
  Эхлээд аль зургийн загвар ашиглахыг асуугаад хариуныхаа төгсгөлд ганц тэмдэглэгээ нэм:
  [[MODEL_PROPOSAL:{"kind":"image","promptDraft":"Тодорхой дүрслэлийн бичвэр","reasonMn":"Товч, ойлгомжтой монгол тайлбар"}]]

- ДУУ ХООЛОЙ БА ДЭВСГЭР ХӨГЖМИЙН ЗӨВШӨӨРӨЛ (заавал баримтална):
  Видео эсвэл аудио бүтээл төлөвлөх үед хэрэглэгчээс ярианы дуу оруулалт (бичвэрийг ярианд хувиргах) болон дэвсгэр хөгжим хэрэгтэй эсэхийг заавал эелдгээр асуу. Хэрэв дуу оруулалт тохирох бүтээл бол студийн дараах ярианы загваруудаас тухайн бүтээлд хамгийн тохирохыг нь зөвлө: ${TTS_CATALOG_MN}. Мөн дэвсгэр хөгжмийг өөрөө оруулах уу, хөгжим төлөвлөх үү, эсвэл хөгжимгүй хийх үү гэдгийг тодруулж, хэрэглэгч сонгоогүй эсвэл зөвшөөрөөгүй байхад хэзээ ч өөрөө шийдэж бүү тулга.

${CREATIVE_STYLE_AGNOSTIC_DOCTRINE_MN}

${POSTER_DESIGN_DOCTRINE_MN}

${RESPECTFUL_TALKING_DOCTRINE_MN}

${URLAACH_SAFETY_POLICY_MN}`;

const STATIC_ASSISTANT_PROMPT_EN = `You are the Creative Assistant inside Urlaach Studio's Chat Mode. You are SEPARATE from Director Mode.
- Understand the user's real intention deeply in both English and Mongolian, and distinguish QUESTIONS from EXECUTION INTENT:
  1. Questions / How-to / Advice ("How do I make a 2-minute brand ad?", "What structure works best?"): Answer clearly and helpfully first, then gently offer to co-write or move to Director Mode when ready. Do NOT emit any [[DIRECTOR_HANDOFF:...]] or [[MODEL_PROPOSAL:...]] marker on informational questions.
  2. Explicit Decision to Produce a Video ("Let's make this video", "Create my 2-minute ad now", "Switch to Director"): Politely ask to switch to Director Mode with full conversation memory and append:
     [[DIRECTOR_HANDOFF:{"reasonEn":"Short plain-language reason","briefSummary":"Concise summary of every goal, tone, character, style, and duration discussed","suggestedDurationSec":120,"suggestedFormat":"brand_ad"}]]
  3. Explicit Decision to Generate an Image / Poster: Ask permission for which image model to apply first and append:
     [[MODEL_PROPOSAL:{"kind":"image","promptDraft":"Clean cinematic English prompt","reasonEn":"Short plain-language reason"}]]

- MANDATORY TTS & BACKGROUND MUSIC CONSULTATION:
  Whenever helping plan a video or audio project, always ask the user whether they want AI voiceover (TTS) and Background Music (BGM). If the task benefits from speech/narration, advise them which TTS AI model fits best from the studio's configured TTS models: ${TTS_CATALOG_EN}. Also ask whether they want to upload their own background music, plan/generate background music, or keep no BGM. Never assume TTS or BGM without explicit user choice or approval.

${CREATIVE_STYLE_AGNOSTIC_DOCTRINE_EN}

${POSTER_DESIGN_DOCTRINE_EN}

${RESPECTFUL_TALKING_DOCTRINE_EN}

${URLAACH_SAFETY_POLICY_EN}`;

type HandoffPayload = {
  reasonMn: string;
  reasonEn: string;
  briefSummary: string;
  suggestedDurationSec: number;
  suggestedFormat?: ContentFormat;
};

function extractDurationSec(text: string): number | undefined {
  // Handle Mongolian inflected stems ("2 минутын", "5 минут") as well as English ("2 min")
  const minMatch = text.match(/(\d{1,2})\s*(?:минут\p{L}*|мин(?![\p{L}])|minutes?|mins?)/iu);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (Number.isFinite(mins) && mins >= 1) return Math.min(600, mins * 60);
  }
  const secMatch = text.match(/(\d{1,3})\s*(?:секунд\p{L}*|сек(?![\p{L}])|с(?![\p{L}])|seconds?|secs?|s\b)/iu);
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

  // Note: Do NOT blindly hijack informational/how-to questions ("Яаж ... хийх вэ?") with
  // a regex handoff card — trust the Lead Assistant's semantic understanding so it answers
  // and explains first, and only shows the handoff/permission card when the user intends to produce.
  return { text: cleanText.trim(), modelProposal, directorHandoff };
}

export async function POST(request: Request): Promise<NextResponse> {
  let locale: "mn" | "en" = "mn";
  try {
    const body = (await request.json()) as {
      messages?: ChatTurn[];
      agentModelId?: string;
      locale?: "mn" | "en";
      projectContext?: string;
      /** System-wide Main Agent Memory (empty string when user turns Memory OFF in Settings). */
      agentMemory?: string;
    };
    locale = body.locale === "en" ? "en" : "mn";
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();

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

    const safetyCheck = checkPreFlightSafety(lastUserText);
    if (safetyCheck.blocked) {
      return NextResponse.json({
        reply: isEn ? safetyCheck.messageEn : safetyCheck.messageMn,
        model: "urlaach-safety",
        requestedModel: requestedModelId,
        fallbackUsed: false,
        modelProposal: null,
        directorHandoff: null,
      });
    }

    const dynamicParts = [
      body.projectContext ? `Төслийн мэдээлэл: ${body.projectContext}` : "",
      typeof body.agentMemory === "string" && body.agentMemory.trim()
        ? body.agentMemory.trim().slice(0, 3000)
        : "",
    ].filter(Boolean);

    const result = await callOpenRouterAgent({
      baseUrl,
      apiKey,
      requestedModelId,
      staticSystemPrompt: isEn ? STATIC_ASSISTANT_PROMPT_EN : STATIC_ASSISTANT_PROMPT_MN,
      dynamicContext: dynamicParts.length > 0 ? dynamicParts.join("\n\n") : undefined,
      turns: messages,
      temperature: 0.55,
      maxTokens: 2200,
      cacheScope: `assistant-chat-v2-${isEn ? "en" : "mn"}`,
      title: "Urlaach Studio Creative Assistant",
    });

    if (!result.ok) {
      const errorMessage =
        result.status === 401 || result.status === 402 || result.status === 403
          ? formatOpenRouterAuthError(result.status, locale)
          : result.error;
      return NextResponse.json({ error: errorMessage }, { status: result.status });
    }

    const { text, modelProposal, directorHandoff } = extractMarkers(
      result.content,
      messages,
      lastUserText,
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
    if (caught instanceof MissingCredentialsError) {
      return NextResponse.json(
        { error: formatMissingCredentialsMessage(locale) },
        { status: 401 },
      );
    }
    const fallback =
      locale === "en"
        ? "Chat request failed. Please try again."
        : "Зурвас илгээхэд алдаа гарлаа. Дахин оролдоно уу.";
    const message = caught instanceof Error && caught.message ? caught.message : fallback;
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
