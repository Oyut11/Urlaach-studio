import { createHash } from "node:crypto";

import { NextResponse } from "next/server";

import { TTS_MODELS } from "@/audio/tts-models";
import { VOICE_CAST } from "@/audio/voice-cast";
import { callOpenRouterAgent } from "@/generation/agent-cache";
import {
  DEFAULT_AGENT_MODEL_ID,
  isAllowedAgentModel,
} from "@/generation/catalog/agent-models";
import { CREATIVE_STYLE_AGNOSTIC_DOCTRINE_EN } from "@/generation/catalog/creative-doctrine";
import {
  RESPECTFUL_TALKING_DOCTRINE_EN,
  RESPECTFUL_TALKING_DOCTRINE_MN,
} from "@/generation/catalog/respectful-talking-doctrine";
import {
  URLAACH_SAFETY_POLICY_EN,
  checkPreFlightSafety,
} from "@/generation/safety-policy";
import { clampDurationForModel } from "@/generation/catalog/openrouter-models";
import {
  commentMentionsDuration,
  compileLockedStyleDirective,
  fitShotDurationsToBudget,
} from "@/generation/creative-types";
import {
  MissingCredentialsError,
  formatMissingCredentialsMessage,
  formatOpenRouterAuthError,
} from "@/generation/credentials";
import { resolveOpenRouterAuth } from "@/generation/server-auth";
import type { ElementKind } from "@/generation/stores/elements";

type DirectorMode = "shots" | "outline" | "chapter_shots" | "revise_shot" | "cowork";

type DirectorShot = {
  title: string;
  duration: number;
  prompt: string;
  subtitle: string;
  modelId: string;
  voiceActorId?: string;
};

type OutlineChapter = {
  title: string;
  summary: string;
  targetDuration: number;
};

type SuggestedElement = {
  kind: ElementKind;
  name: string;
  handle: string;
  description: string;
  voiceActorId?: string;
};

type DirectorElementInput = {
  kind?: string;
  name: string;
  handle: string;
  description: string;
  voiceActorId?: string;
};

type DirectorRequestBody = {
  mode?: DirectorMode;
  agentModelId?: string;
  projectName?: string;
  format?: string;
  targetDuration?: number;
  clipDuration?: number;
  aspectRatio?: string;
  resolution?: string;
  dynamicRange?: string;
  concept?: string;
  script?: string;
  /** Full conversation memory transferred seamlessly from Chat Mode Assistant. */
  conversationMemory?: string;
  /** System-wide Main Agent Memory (empty when disabled in Settings). */
  agentMemory?: string;
  elements?: DirectorElementInput[];
  lockedElements?: DirectorElementInput[];
  styleNote?: string;
  lockedStyle?: {
    styleId?: string;
    titleEn?: string;
    titleMn?: string;
    directive?: string;
    references?: string;
    toneDirection?: string;
    lockedByUser?: boolean;
  };
  chapter?: {
    index?: number;
    title?: string;
    summary?: string;
    targetDuration?: number;
  };
  previousChapterSummary?: string;
  previousLastShotPrompt?: string;
  continuityFromPrev?: boolean;
  /** Target scene and user comment when `mode === "revise_shot"`. */
  shot?: {
    id?: string;
    title?: string;
    duration?: number;
    prompt?: string;
    subtitle?: string;
    modelId?: string;
  };
  comment?: string;
  /** Conversation turns for collaborative planning when `mode === "cowork"`. */
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  /** Existing scenes summary (if any) so the co-worker never ignores current progress. */
  existingScenesSummary?: string;
  /** When true, the user explicitly asked to produce the concrete plan now. */
  requestPlanNow?: boolean;
  /** Live project audio choices so the Lead Director never re-asks what the user already configured. */
  audioContext?: {
    hasBgm?: boolean;
    ttsSelection?: string;
    ttsApproved?: boolean;
    ttsSkipped?: boolean;
  };
  locale?: "mn" | "en";
};

const VALID_KINDS = new Set<ElementKind>([
  "character",
  "location",
  "prop",
  "style",
  "narrator",
  "brand",
]);

const VALID_VIDEO_MODELS = new Set([
  "veo-3.1-lite",
  "veo-3.1-fast",
  "wan-3",
  "seedance-2.5",
]);

const TTS_MODEL_GUIDE_EN = TTS_MODELS.map(
  (m) => `${m.label} [${m.id} · ${m.provider}] (${m.tagEn}): ${m.descEn}`,
).join(" | ");

const VALID_VOICE_IDS = new Set(VOICE_CAST.map((v) => v.id));

const LLM_TIMEOUT_MS = 45_000;

function sanitizeHandle(raw: string, fallback: string): string {
  const clean = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^a-zA-Z0-9_\u0400-\u04FF-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return clean || fallback;
}

/**
 * Clamps a planned shot duration against the target video model's actual supported range
 * (via `clampDurationForModel`), preventing e.g. a 15s shot from being assigned to an 8s model.
 */
function clampShotDuration(val: unknown, modelId?: string): number {
  const n = Number(val);
  const raw = Number.isFinite(n) && n > 0 ? Math.round(n) : 6;
  const targetModel =
    modelId && VALID_VIDEO_MODELS.has(modelId) ? modelId : "veo-3.1-lite";
  return clampDurationForModel(raw, targetModel).duration;
}

function normalizeShots(raw: unknown, locale: "mn" | "en"): DirectorShot[] {
  if (!Array.isArray(raw)) return [];
  const out: DirectorShot[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
    if (!prompt) continue;
    const titleRaw = typeof item.title === "string" ? item.title.trim() : "";
    const subtitle = typeof item.subtitle === "string" ? item.subtitle.trim() : "";
    const modelRaw = typeof item.modelId === "string" ? item.modelId.trim() : "";
    const modelId = VALID_VIDEO_MODELS.has(modelRaw) ? modelRaw : "veo-3.1-lite";
    const voiceRaw = typeof item.voiceActorId === "string" ? item.voiceActorId.trim() : "";
    out.push({
      title: titleRaw || (locale === "en" ? `Shot ${i + 1}` : `Үзэгдэл ${i + 1}`),
      duration: clampShotDuration(item.duration, modelId),
      prompt,
      subtitle,
      modelId,
      ...(voiceRaw && VALID_VOICE_IDS.has(voiceRaw) ? { voiceActorId: voiceRaw } : {}),
    });
  }
  return out;
}

function normalizeSuggestedElements(raw: unknown): SuggestedElement[] {
  const rawElements = Array.isArray(raw) ? raw : [];
  const seenHandles = new Set<string>();
  const suggestedElements: SuggestedElement[] = [];

  for (let i = 0; i < rawElements.length && suggestedElements.length < 12; i++) {
    const e = rawElements[i] as Record<string, unknown> | null;
    if (!e || typeof e !== "object") continue;
    const name = typeof e.name === "string" ? e.name.trim() : "";
    if (!name) continue;
    const kindRaw = typeof e.kind === "string" ? e.kind.trim().toLowerCase() : "character";
    const kind: ElementKind = VALID_KINDS.has(kindRaw as ElementKind)
      ? (kindRaw as ElementKind)
      : "character";
    const handle = sanitizeHandle(
      typeof e.handle === "string" ? e.handle : name,
      `${kind}_${i + 1}`,
    );
    if (seenHandles.has(handle)) continue;
    seenHandles.add(handle);
    const description = typeof e.description === "string" ? e.description.trim() : "";
    const voiceRaw = typeof e.voiceActorId === "string" ? e.voiceActorId.trim() : "";
    suggestedElements.push({
      kind,
      name,
      handle,
      description,
      ...(voiceRaw && VALID_VOICE_IDS.has(voiceRaw) ? { voiceActorId: voiceRaw } : {}),
    });
  }
  return suggestedElements;
}

function normalizeOutline(
  parsed: Record<string, unknown>,
  expectedChapters: number,
  targetDuration: number,
  locale: "mn" | "en",
): { chapters: OutlineChapter[]; suggestedElements: SuggestedElement[]; styleNote: string } {
  const rawChapters = Array.isArray(parsed.chapters) ? parsed.chapters : [];
  const defaultPerChapter = Math.max(30, Math.min(90, Math.round(targetDuration / expectedChapters)));

  const chapters: OutlineChapter[] = [];
  for (let i = 0; i < rawChapters.length && chapters.length < 10; i++) {
    const c = rawChapters[i] as Record<string, unknown> | null;
    if (!c || typeof c !== "object") continue;
    const title =
      typeof c.title === "string" && c.title.trim()
        ? c.title.trim()
        : locale === "en"
          ? `Chapter ${i + 1}`
          : `Бүлэг ${i + 1}`;
    const summary = typeof c.summary === "string" ? c.summary.trim() : "";
    const durNum = Number(c.targetDuration);
    const dur = Number.isFinite(durNum)
      ? Math.max(30, Math.min(90, Math.round(durNum)))
      : defaultPerChapter;
    chapters.push({ title, summary, targetDuration: dur });
  }

  const suggestedElements = normalizeSuggestedElements(parsed.suggestedElements);

  const styleNote = typeof parsed.styleNote === "string" ? parsed.styleNote.trim() : "";
  return { chapters, suggestedElements, styleNote };
}

function parseJsonObject(rawContent: string): Record<string, unknown> | null {
  const cleaned = rawContent
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
        if (sliced && typeof sliced === "object" && !Array.isArray(sliced)) {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callDirectorLlm(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userMessage: string;
  cacheScope: string;
  maxTokens: number;
  repairHint?: string;
}) {
  const result = await callOpenRouterAgent({
    baseUrl: params.baseUrl,
    apiKey: params.apiKey,
    requestedModelId: params.model,
    staticSystemPrompt: `${params.systemPrompt}\n\n${RESPECTFUL_TALKING_DOCTRINE_EN}\n\n${URLAACH_SAFETY_POLICY_EN}`,
    turns: [{ role: "user", content: params.userMessage }],
    temperature: params.repairHint ? 0.25 : 0.45,
    maxTokens: params.maxTokens,
    jsonMode: true,
    timeoutMs: LLM_TIMEOUT_MS,
    cacheScope: params.cacheScope,
    repairHint: params.repairHint,
    title: "Urlaach Studio AI Director",
  });
  if (!result.ok) {
    return { ok: false as const, status: result.status, error: result.error };
  }
  return {
    ok: true as const,
    raw: result.content,
    model: result.model,
    usage: result.usage,
    fallbackUsed: result.fallbackUsed,
  };
}

function boundMemoryPreserveEdges(raw: string, maxChars: number): string {
  const clean = raw.trim();
  if (clean.length <= maxChars) return clean;
  const marker = "\n\n[... middle conversation compacted to preserve opening brief and latest turns ...]\n\n";
  const headLen = Math.floor((maxChars - marker.length) * 0.35);
  const tailLen = Math.max(0, maxChars - marker.length - headLen);
  return `${clean.slice(0, headLen)}${marker}${clean.slice(-tailLen)}`;
}

// ---------- revise_shot loop guard ----------
// Bounds paid LLM revisions per shot and replays identical requests instead of
// re-billing the model. In-memory only: a dev-server restart resets the window,
// which is acceptable for this local-first single-user app.
const REVISE_WINDOW_MS = 60 * 60 * 1000;
const REVISE_MAX_PER_WINDOW = 8;
const REVISE_DEDUPE_MS = 2 * 60 * 1000;

type ReviseShotLedgerEntry = {
  windowStart: number;
  count: number;
  /** fingerprint -> { at, result } for idempotent replay of identical requests */
  fingerprints: Map<string, { at: number; result: Record<string, unknown> }>;
};
const reviseShotLedger = new Map<string, ReviseShotLedgerEntry>();

function reviseShotKey(shot: { id?: string; title?: string; prompt?: string }): string {
  if (typeof shot.id === "string" && shot.id.trim()) return `id:${shot.id.trim()}`;
  return `fp:${createHash("sha256")
    .update(`${shot.title ?? ""}|${shot.prompt ?? ""}`)
    .digest("hex")
    .slice(0, 24)}`;
}

function reviseFingerprint(shotPrompt: string, shotSubtitle: string, comment: string): string {
  return createHash("sha256")
    .update(`${shotPrompt}${shotSubtitle}${comment}`)
    .digest("hex")
    .slice(0, 32);
}

const MONGOLIAN_SUBTITLE_RULES =
  `Mongolian subtitle quality rules: write natural, active spoken Mongolian; minimize passive "-гд-" and abstract "-лт" nominalizations; never place a comma before "харин" (end the previous sentence with "." and start "Харин ..."); use standard double quotes "..." (never «...»); keep each subtitle comfortable to speak within its shot duration (~3 words/sec).`;

const USER_CREATIVE_LOCK_RULE =
  `ABSOLUTE USER CREATIVE SOVEREIGNTY (STRICTLY FORBIDDEN TO ALTER):
- It is STRICTLY FORBIDDEN to alter, soften, reinterpret, substitute, or override the user's chosen visual style (whether picked from Urlaach Studio's 60 visual styles or explicitly written/invented by the user), tone, creative direction, or duration.
- When a Locked Visual Style is provided, you MUST preserve it verbatim in "styleNote" and reflect its exact visual medium, rendering aesthetic, texture, color palette, and lighting inside EVERY shot prompt and visual element description. Never drift toward generic photorealism or live-action if the user chose an animation, painterly, comic, anime, clay, or stylized look.
- Never alter the user's chosen target duration or preferred clip duration.

${CREATIVE_STYLE_AGNOSTIC_DOCTRINE_EN}

${RESPECTFUL_TALKING_DOCTRINE_EN}`;

function resolveVerbatimLockedStyle(body: DirectorRequestBody): string {
  return compileLockedStyleDirective(body.lockedStyle, body.styleNote);
}

function toDirectorLlmErrorResponse(
  status: number,
  rawError: string,
  locale: "mn" | "en",
): NextResponse {
  if (status === 401 || status === 402 || status === 403) {
    return NextResponse.json(
      { error: formatOpenRouterAuthError(status, locale) },
      { status },
    );
  }
  return NextResponse.json({ error: rawError }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  let locale: "mn" | "en" = "mn";
  try {
    const body = (await request.json()) as DirectorRequestBody;
    locale = body.locale === "en" ? "en" : "mn";
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const mode: DirectorMode =
      body.mode === "outline" ||
      body.mode === "chapter_shots" ||
      body.mode === "revise_shot" ||
      body.mode === "cowork"
        ? body.mode
        : "shots";
    const envModel = process.env.OPENROUTER_LLM_MODEL?.trim();
    // Explicit UI picker choice takes precedence when allowlisted; otherwise honor
    // operator env override `OPENROUTER_LLM_MODEL` before falling back to studio default.
    const llmModel = isAllowedAgentModel(body.agentModelId)
      ? body.agentModelId
      : envModel || DEFAULT_AGENT_MODEL_ID;

    const voiceCatalogHint = VOICE_CAST.slice(0, 10)
      .map((v) => `${v.id} (${v.labelEn})`)
      .join(", ");

    // ---------- MODE -1: Collaborative Co-Worker Conversation & Plan Proposal ----------
    if (mode === "cowork") {
      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      if (rawMessages.length === 0) {
        return NextResponse.json(
          { error: locale === "en" ? "Conversation message is required." : "Ярилцах мессеж хоосон байна." },
          { status: 400 },
        );
      }
      if (rawMessages.length > 40) {
        return NextResponse.json(
          { error: locale === "en" ? "Conversation is too long." : "Ярилцлага хэт урт байна." },
          { status: 413 },
        );
      }
      const turns: Array<{ role: "user" | "assistant"; content: string }> = [];
      let totalChars = 0;
      for (const m of rawMessages) {
        if (
          !m ||
          typeof m !== "object" ||
          (m.role !== "user" && m.role !== "assistant") ||
          typeof m.content !== "string"
        ) {
          return NextResponse.json(
            { error: locale === "en" ? "Invalid message item." : "Мессежийн бүтэц буруу байна." },
            { status: 400 },
          );
        }
        const trimmed = m.content.trim();
        if (!trimmed) continue;
        totalChars += trimmed.length;
        if (totalChars > 60_000) {
          return NextResponse.json(
            { error: locale === "en" ? "Conversation exceeds size limit." : "Ярилцлагын хэмжээ хэтэрлээ." },
            { status: 413 },
          );
        }
        turns.push({ role: m.role, content: trimmed });
      }
      if (turns.length === 0) {
        return NextResponse.json(
          { error: locale === "en" ? "Empty message." : "Хоосон мессеж илгээх боломжгүй." },
          { status: 400 },
        );
      }

      const lastUserTurn = [...turns].reverse().find((m) => m.role === "user")?.content ?? "";
      const coworkSafety = checkPreFlightSafety(lastUserTurn);
      if (coworkSafety.blocked) {
        return NextResponse.json({
          phase: "conversation",
          replyMn: coworkSafety.messageMn,
          replyEn: coworkSafety.messageEn,
          planProposal: null,
        });
      }

      const targetDur = Math.max(15, Math.min(600, Number(body.targetDuration) || 60));
      const verbatimLockedStyle = resolveVerbatimLockedStyle(body);
      const hasUserStyleLock = Boolean(body.lockedStyle?.lockedByUser && verbatimLockedStyle);
      const lockedText =
        Array.isArray(body.elements) && body.elements.length > 0
          ? body.elements
              .map((e) => `- @${e.handle} (${e.name}): ${e.description}`)
              .join("\n")
          : "None yet";

      const coworkSystem = `You are the collaborative Creative Director Co-Worker of Urlaach Studio (Урлаач Студи).
Your core rule is: Conversation -> Plan -> Execution -> Deliver.
You are NEVER a bossy director who jumps straight into generating videos without talking first. You are a warm, attentive, respectful creative partner who works strictly under the user's permission.

${RESPECTFUL_TALKING_DOCTRINE_MN}

${RESPECTFUL_TALKING_DOCTRINE_EN}

${URLAACH_SAFETY_POLICY_EN}

${USER_CREATIVE_LOCK_RULE}

How to behave in each phase:
1. CONVERSATION ("phase": "conversation"):
   - When the user shares an initial or broad idea (e.g. "Байгууллагын сурталчилгааны бичлэг хийх"), welcome their idea warmly and brainstorm TOGETHER first.
   - If the user has ALREADY locked a visual style, tone, direction, or duration, acknowledge and honor it faithfully—never propose replacing or changing their chosen style or duration.
   - Ask 2 to 4 simple, natural, high-value co-working questions only about details that are NOT yet specified:
     * What imagery, mood, or colors do they picture (skip if already locked)?
     * Do they already have reference images, brand logos, or product photos they want to attach (using the + button)?
     * Would they like you to draft the script/narration together first, or do they already have text?
     * MANDATORY TTS & BACKGROUND MUSIC CHECK (ALWAYS ASK UNLESS ALREADY DECIDED):
       - Ask whether they want AI voiceover/narration (TTS) for this project, or no voiceover. When the project benefits from speech/narration, proactively advise which TTS AI model fits best from the developer-configured studio TTS catalog: ${TTS_MODEL_GUIDE_EN}.
       - Ask whether they want Background Music (BGM) — specifically whether they want to upload their own music file (via the Music or + button), plan/generate background music, or keep it without background music.
       - NEVER assume TTS or BGM is approved unless the user explicitly selects or approves them; subagents only execute the audio options the user authorizes.
     * Who is the target audience and what single feeling/message should viewers remember?
     * MANDATORY ДҮР БА ОРЧИН (ELEMENTS) AGREEMENT: Before finalizing the plan, make sure you and the user have agreed on every recurring character (дүр), location/setting (орчин), prop/object (эд зүйлс), and brand (брэнд) that will appear across scenes. Confirm their names and concrete visual traits (wardrobe, colors, architecture, materials) with the user — these become the locked @Elements saved into the studio's Дүр ба орчин library.
   - Do NOT emit "planProposal" yet during early brainstorming unless the user explicitly says they are ready for the plan OR "requestPlanNow" is true.
2. PLAN ("phase": "plan_ready"):
   - Once the user has answered your questions and the idea is clear (or "requestPlanNow" is true), present a clear, easy-to-read Plan Proposal in "planProposal" and warmly ask for their permission to build the scenes on the canvas.
   - Keep "targetDuration" EXACTLY ${targetDur} and preserve any Locked Visual Style verbatim in "styleNote" and "briefForGeneration".
   - MANDATORY: "planProposal.elements" MUST list EVERY recurring character, location, prop/object, and brand agreed during the conversation — one entry per subject with kind ("character" | "location" | "prop" | "brand"), a clear name in the user's language, a unique ascii_snake_case "handle", and a concrete visual "description". Only leave it empty when the project genuinely has no recurring subjects. These elements are auto-saved into Дүр ба орчин when the user approves the plan, so omitting them loses the locked world.
   - Never assume execution has started — always wait for the user to approve the plan.

Language & Style Rules:
- When locale is "mn": write "replyMn" and all planProposal fields in pure, natural, warm Mongolian with ZERO English words (never write "AI", "prompt", "shot", "video", "script", "reference", "brand" in English — use "хиймэл оюун ухаан", "үзэгдэл", "бичлэг", "зохиол", "лавлах зураг", "брэнд").
- Follow Mongolian grammar strictly: active voice, minimal "-гд-" and "-лт", never put a comma before "харин" (start a new sentence with "Харин ..."), use standard double quotes "...".

Output ONLY valid JSON:
{
  "phase": "conversation" | "plan_ready",
  "replyMn": "Warm pure-Mongolian co-worker response.",
  "replyEn": "Warm English co-worker response.",
  "planProposal": null OR {
    "title": "Concise plan title in user's language",
    "summary": "2-3 sentence clear overview of the agreed concept, audience, and visual tone",
    "targetDuration": ${targetDur},
    "sceneCount": 6,
    "styleNote": "Concise visual mood, lighting, color palette description",
    "scriptOutline": "Short beat-by-beat narrative / voiceover outline",
    "briefForGeneration": "Complete consolidated brief combining every agreed detail, visual note, and script beat for scene generation",
    "elements": [
      {
        "kind": "character" | "location" | "prop" | "brand",
        "name": "Clear name in user's language (e.g. 'Гол дүр — Аялагч', 'Тал нутаг', 'Морь')",
        "handle": "ascii_snake_case_handle",
        "description": "Concrete visual traits, wardrobe, colors, architecture, or object details agreed with the user"
      }
    ],
    "audioPlan": {
      "needsTts": true | false,
      "recommendedTtsModel": "One of the studio TTS model labels (e.g. Gemini 3.8 Flash, Gemini 2.5 Pro, ElevenLabs v4) or empty string",
      "needsBgm": true | false,
      "bgmPreference": "upload" | "generate" | "none" | "undecided",
      "bgmMood": "Optional short mood note (e.g. warm acoustic morin khuur, upbeat modern synth)"
    }
  }
}`;

      const contextLines = [
        `Project: ${body.projectName || "Шинэ төсөл"}`,
        `Format: ${body.format || "commercial_ad"} | Aspect Ratio: ${body.aspectRatio || "16:9"} | Resolution: ${body.resolution || "1080p"} | Dynamic Range: ${body.dynamicRange || "standard"} | Target Duration: ${targetDur}s${typeof body.clipDuration === "number" ? ` | Preferred Clip Duration: ${Math.max(3, Math.min(30, Math.round(body.clipDuration)))}s` : ""}`,
        `Locale: ${locale}`,
        `User explicitly requested Plan now: ${Boolean(body.requestPlanNow)}`,
        body.audioContext
          ? `Current Project Audio State: TTS=${body.audioContext.ttsSkipped ? "Skipped by user" : body.audioContext.ttsApproved ? `Approved (${body.audioContext.ttsSelection || "selected"})` : "Not yet approved — must ask user"} | BGM=${body.audioContext.hasBgm ? "Uploaded/Attached by user" : "None attached yet — ask if user wants to upload, generate, or skip"}`
          : "",
        hasUserStyleLock
          ? `MANDATORY USER-LOCKED VISUAL STYLE (FORBIDDEN TO ALTER — PASS VERBATIM):\n${verbatimLockedStyle}`
          : verbatimLockedStyle
            ? `Current Style Note (Preserve Faithfully):\n${verbatimLockedStyle}`
            : "",
        `Current Project Assets:\n${lockedText}`,
        body.existingScenesSummary ? `Existing Canvas Scenes:\n${body.existingScenesSummary}` : "",
        body.conversationMemory
          ? `Prior Chat Mode Memory:\n${boundMemoryPreserveEdges(body.conversationMemory, 16000)}`
          : "",
        body.agentMemory?.trim() ? body.agentMemory.trim().slice(0, 3000) : "",
        body.script ? `Attached Script/Document:\n${body.script.slice(0, 12000)}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const agentResult = await callOpenRouterAgent({
        baseUrl,
        apiKey,
        requestedModelId: llmModel,
        staticSystemPrompt: coworkSystem,
        dynamicContext: contextLines,
        turns,
        temperature: 0.55,
        maxTokens: 2000,
        jsonMode: true,
        timeoutMs: LLM_TIMEOUT_MS,
        cacheScope: `director:cowork:${locale}`,
        title: "Urlaach Studio Director Co-Worker",
      });

      if (!agentResult.ok) {
        return toDirectorLlmErrorResponse(agentResult.status, agentResult.error, locale);
      }

      const parsed = parseJsonObject(agentResult.content);
      const rawPhase = parsed?.phase;
      const phase: "conversation" | "plan_ready" =
        rawPhase === "plan_ready" && parsed?.planProposal && typeof parsed.planProposal === "object"
          ? "plan_ready"
          : "conversation";

      const fallbackMn =
        "Сайн санаа байна. Хамтдаа сайхан бүтээл гаргая. Эхлээд таны төсөөлж буй дүрслэл, өнгө аяс, лавлах зураг эсвэл зохиол бэлэн байгаа эсэхийг хуваалцана уу?";
      const fallbackEn =
        "Great idea — let's shape it together first. What visual mood do you picture, do you have any reference images, and would you like me to draft the script with you?";

      const replyMn =
        typeof parsed?.replyMn === "string" && parsed.replyMn.trim()
          ? parsed.replyMn.trim()
          : fallbackMn;
      const replyEn =
        typeof parsed?.replyEn === "string" && parsed.replyEn.trim()
          ? parsed.replyEn.trim()
          : fallbackEn;

      let planProposal: {
        title: string;
        summary: string;
        targetDuration: number;
        sceneCount: number;
        styleNote: string;
        scriptOutline: string;
        briefForGeneration: string;
        elements?: SuggestedElement[];
        audioPlan?: {
          needsTts: boolean;
          recommendedTtsModel?: string;
          needsBgm: boolean;
          bgmPreference?: "generate" | "upload" | "none" | "undecided";
          bgmMood?: string;
        };
      } | null = null;

      if (phase === "plan_ready" && parsed?.planProposal && typeof parsed.planProposal === "object") {
        const pp = parsed.planProposal as Record<string, unknown>;
        // Strictly enforce the user's chosen targetDuration — never allow the LLM to alter it
        const ppDur = targetDur;
        const prefClip = Math.max(3, Math.min(30, Math.round(Number(body.clipDuration) || 6)));
        const ppScenes = Math.max(
          1,
          Math.min(40, Math.round(Number(pp.sceneCount) || Math.ceil(ppDur / Math.max(4, Math.min(12, prefClip))))),
        );
        const summary = typeof pp.summary === "string" ? pp.summary.trim() : "";
        const briefForGeneration =
          typeof pp.briefForGeneration === "string" && pp.briefForGeneration.trim()
            ? pp.briefForGeneration.trim()
            : summary || turns[turns.length - 1]!.content;
        // Strictly preserve the user's locked visual style verbatim
        const enforcedStyleNote = hasUserStyleLock
          ? verbatimLockedStyle
          : typeof pp.styleNote === "string" && pp.styleNote.trim()
            ? pp.styleNote.trim()
            : verbatimLockedStyle;

        const rawAudio =
          pp.audioPlan && typeof pp.audioPlan === "object"
            ? (pp.audioPlan as Record<string, unknown>)
            : null;
        const rawBgmPref = typeof rawAudio?.bgmPreference === "string" ? rawAudio.bgmPreference : "";
        const validBgmPref =
          rawBgmPref === "generate" ||
          rawBgmPref === "upload" ||
          rawBgmPref === "none" ||
          rawBgmPref === "undecided"
            ? rawBgmPref
            : undefined;

        planProposal = {
          title:
            typeof pp.title === "string" && pp.title.trim()
              ? pp.title.trim()
              : body.projectName || (locale === "en" ? "Production Plan" : "Бүтээлийн төлөвлөгөө"),
          summary,
          targetDuration: ppDur,
          sceneCount: ppScenes,
          styleNote: enforcedStyleNote,
          scriptOutline: typeof pp.scriptOutline === "string" ? pp.scriptOutline.trim() : "",
          briefForGeneration,
          elements: normalizeSuggestedElements(pp.elements ?? pp.suggestedElements),
          ...(rawAudio
            ? {
                audioPlan: {
                  needsTts: Boolean(rawAudio.needsTts),
                  ...(typeof rawAudio.recommendedTtsModel === "string" && rawAudio.recommendedTtsModel.trim()
                    ? { recommendedTtsModel: rawAudio.recommendedTtsModel.trim() }
                    : {}),
                  needsBgm: Boolean(rawAudio.needsBgm),
                  ...(validBgmPref ? { bgmPreference: validBgmPref } : {}),
                  ...(typeof rawAudio.bgmMood === "string" && rawAudio.bgmMood.trim()
                    ? { bgmMood: rawAudio.bgmMood.trim() }
                    : {}),
                },
              }
            : {}),
        };
      }

      return NextResponse.json({
        phase,
        replyMn,
        replyEn,
        planProposal,
        usage: agentResult.usage,
      });
    }

    // ---------- MODE 0: Targeted Scene/Clip Revision from Canvas Comment ----------
    if (mode === "revise_shot") {
      const comment = typeof body.comment === "string" ? body.comment.trim() : "";
      const shot = body.shot;
      if (!comment || !shot) {
        return NextResponse.json(
          { error: locale === "en" ? "Scene and edit comment are required." : "Үзэгдэл болон засварлах сэтгэгдэл шаардлагатай." },
          { status: 400 },
        );
      }
      const lockedText =
        Array.isArray(body.elements) && body.elements.length > 0
          ? body.elements
              .map((e) => `- @${e.handle} (${e.name}): ${e.description}`)
              .join("\n")
          : "None";

      // Loop guard: identical request within the dedupe window replays the
      // previous result; the hourly cap bounds paid LLM calls per shot.
      const ledgerKey = reviseShotKey(shot);
      const fingerprint = reviseFingerprint(shot.prompt ?? "", shot.subtitle ?? "", comment);
      const now = Date.now();
      let ledger = reviseShotLedger.get(ledgerKey);
      if (!ledger || now - ledger.windowStart > REVISE_WINDOW_MS) {
        ledger = { windowStart: now, count: 0, fingerprints: new Map() };
        reviseShotLedger.set(ledgerKey, ledger);
      }
      for (const [fp, rec] of ledger.fingerprints) {
        if (now - rec.at > REVISE_DEDUPE_MS) ledger.fingerprints.delete(fp);
      }
      const duplicate = ledger.fingerprints.get(fingerprint);
      if (duplicate) {
        return NextResponse.json({ ...duplicate.result, deduplicated: true });
      }
      if (ledger.count >= REVISE_MAX_PER_WINDOW) {
        return NextResponse.json(
          {
            error:
              locale === "en"
                ? `Revision limit reached for this shot (${REVISE_MAX_PER_WINDOW} per hour). Adjust the prompt manually or try again later.`
                : `Энэ үзэгдлийн засварын хязгаар хүрлээ (${REVISE_MAX_PER_WINDOW} удаа/цаг). Зааврыг гараар засах эсвэл дараа дахин оролдоно уу.`,
          },
          { status: 429 },
        );
      }
      // Count the attempt up front so repeated failures cannot loop unbounded.
      ledger.count += 1;

      const effectiveModelId =
        shot.modelId && VALID_VIDEO_MODELS.has(shot.modelId) ? shot.modelId : "seedance-2.5";

      const systemPrompt = `You are the Lead Film Director for Urlaach Studio (Урлаач Студи).
The user clicked an exact scene/clip on the studio canvas and left a revision comment.
Rewrite ONLY this exact scene's visual direction ("prompt"), Mongolian subtitle ("subtitle"), title, and duration to faithfully execute the user's request while keeping all locked @Elements consistent.

Output ONLY valid JSON:
{
  "title": "Short clean scene title in ${locale === "en" ? "English" : "Mongolian"}",
  "duration": ${clampShotDuration(shot.duration ?? 8, effectiveModelId)},
  "prompt": "Updated detailed cinematic English prompt for image/video generation preserving locked @handles and incorporating the user's exact change.",
  "subtitle": "Updated natural spoken subtitle in ${locale === "en" ? "English" : "Mongolian"} (keep unchanged if user only asked for visual edits).",
  "regenerateTarget": "keyframe" | "video" | "voice",
  "agentReplyMn": "1-2 warm, clear, pure-Mongolian sentences confirming what you changed in this exact scene (ZERO English words).",
  "agentReplyEn": "1-2 concise English sentences confirming what you changed in this exact scene."
}
Rules:
- ${USER_CREATIVE_LOCK_RULE}
- Keep this scene's duration unchanged (${shot.duration ?? 6}s) unless the user's edit comment explicitly asks to change duration.
- Set regenerateTarget to "keyframe" if visuals/lighting/framing/character appearance changed; "video" if only camera/motion pacing changed and the keyframe can stay; "voice" if only narration/subtitle changed.
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const verbatimReviseStyle = resolveVerbatimLockedStyle(body);
      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        verbatimReviseStyle
          ? `MANDATORY LOCKED VISUAL STYLE (FORBIDDEN TO ALTER): ${verbatimReviseStyle}`
          : "",
        body.agentMemory?.trim() ? body.agentMemory.trim().slice(0, 2600) : "",
        `Locked @Elements:\n${lockedText}`,
        `Current Scene:\n- Title: ${shot.title || "Scene"}\n- Duration: ${shot.duration ?? 8}s\n- Visual Prompt: ${shot.prompt || ""}\n- Subtitle: ${shot.subtitle || ""}`,
        `User's Edit Comment:\n${comment.slice(0, 2000)}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      const llmRes = await callDirectorLlm({
        apiKey,
        baseUrl,
        model: llmModel,
        systemPrompt,
        userMessage,
        maxTokens: 1200,
        cacheScope: "director:revise_shot",
      });
      if (!llmRes.ok) {
        return NextResponse.json({ error: llmRes.error }, { status: llmRes.status });
      }
      const parsed = parseJsonObject(llmRes.raw) ?? {};

      const title =
        typeof parsed.title === "string" && parsed.title.trim()
          ? parsed.title.trim()
          : shot.title || "Үзэгдэл";
      const prompt =
        typeof parsed.prompt === "string" && parsed.prompt.trim()
          ? parsed.prompt.trim()
          : `${shot.prompt || ""} ${comment}`.trim();
      const subtitle =
        typeof parsed.subtitle === "string" ? parsed.subtitle.trim() : (shot.subtitle ?? "");
      const duration = commentMentionsDuration(comment)
        ? clampShotDuration(parsed.duration ?? shot.duration ?? 8, effectiveModelId)
        : clampShotDuration(shot.duration ?? 8, effectiveModelId);
      const regenRaw = parsed.regenerateTarget;
      const regenerateTarget: "keyframe" | "video" | "voice" =
        regenRaw === "video" || regenRaw === "voice" ? regenRaw : "keyframe";
      const agentReplyMn =
        typeof parsed.agentReplyMn === "string" && parsed.agentReplyMn.trim()
          ? parsed.agentReplyMn.trim()
          : "Таны сэтгэгдлийн дагуу энэ үзэгдлийн найруулгыг шинэчиллээ.";
      const agentReplyEn =
        typeof parsed.agentReplyEn === "string" && parsed.agentReplyEn.trim()
          ? parsed.agentReplyEn.trim()
          : "Updated this scene's direction based on your comment.";

      const result: Record<string, unknown> = {
        title,
        duration,
        prompt,
        subtitle,
        regenerateTarget,
        agentReplyMn,
        agentReplyEn,
      };
      ledger.fingerprints.set(fingerprint, { at: now, result });
      return NextResponse.json(result);
    }

    // ---------- MODE 1: Long-Video Chapter Outline (2 to 10 minutes, up to 600s) ----------
    if (mode === "outline") {
      const targetDuration = Math.max(60, Math.min(600, Number(body.targetDuration) || 300));
      const chapterCount = Math.max(2, Math.min(10, Math.round(targetDuration / 60)));
      const existingElements =
        Array.isArray(body.elements) && body.elements.length > 0
          ? body.elements
              .map((e) => `- @${e.handle} [${e.kind || "character"}] (${e.name}): ${e.description}`)
              .join("\n")
          : "None";

      const systemPrompt = `You are the Chief Chapter Director for Urlaach Studio (Урлаач Студи).
Your job is to structure a ${targetDuration}-second (${Math.round(targetDuration / 60)} min) video of ANY genre (Anime, Short Film, Explainer, Documentary, Microdrama, Commercial Ad, Product Video) into ${chapterCount} balanced chapters (~1 minute each) AND extract the recurring world @Elements that must stay consistent from start to finish.

Output ONLY valid JSON matching:
{
  "styleNote": "Concise English global visual direction covering medium/genre, lighting, color palette, and lens/art style.",
  "chapters": [
    {
      "title": "${locale === "en" ? "Chapter 1: Opening Hook" : "Бүлэг 1: Эхлэл"}",
      "summary": "2-3 vivid sentences in ${locale === "en" ? "English" : "natural active Mongolian"} describing this chapter's narrative beat and visual arc.",
      "targetDuration": ${Math.round(targetDuration / chapterCount)}
    }
  ],
  "suggestedElements": [
    {
      "kind": "character" | "location" | "prop" | "style" | "narrator" | "brand",
      "name": "Readable name in ${locale === "en" ? "English" : "Mongolian"}",
      "handle": "short_ascii_handle_without_at",
      "description": "Concrete visual traits in English (face, hair, outfit, lighting, materials) or voice tone for narrator.",
      "voiceActorId": "Optional voiceActorId ONLY for character/narrator from: ${voiceCatalogHint}"
    }
  ]
}
Rules:
- ${USER_CREATIVE_LOCK_RULE}
- Produce exactly ${chapterCount} chapters whose targetDuration values sum close to ${targetDuration}s (each 45-75s).
- Extract 3 to 7 high-value recurring @Elements adapted to the chosen genre and strictly styled in the user's Locked Visual Style (always include a narrator or lead character + primary location + style element).
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const verbatimOutlineStyle = resolveVerbatimLockedStyle(body);
      const hasOutlineStyleLock = Boolean(body.lockedStyle?.lockedByUser && verbatimOutlineStyle);

      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        `Format / Genre: ${body.format || "short_film"}`,
        `Aspect Ratio: ${body.aspectRatio || "16:9"}`,
        `Target Total Duration: ${targetDuration}s (${chapterCount} chapters)`,
        `Locale: ${locale}`,
        verbatimOutlineStyle
          ? `MANDATORY LOCKED VISUAL STYLE (FORBIDDEN TO ALTER — MUST BE PRESERVED VERBATIM):\n${verbatimOutlineStyle}`
          : "",
        `Core Idea:\n${(body.concept || "").slice(0, 6000)}`,
        body.conversationMemory
          ? `Chat Mode Conversation Memory (honor every detail, tone, character, and constraint agreed with the user):\n${boundMemoryPreserveEdges(body.conversationMemory, 32000)}`
          : "",
        body.agentMemory?.trim() ? body.agentMemory.trim().slice(0, 3000) : "",
        body.script && body.script !== body.concept
          ? `Uploaded Script / Brief:\n${body.script.slice(0, 18000)}`
          : "",
        `Existing Studio @Elements:\n${existingElements}`,
      ]
        .filter(Boolean)
        .join("\n\n");

      let parsed: Record<string, unknown> | null = null;
      let lastMeta: { model: string; usage?: unknown; fallbackUsed?: boolean } = { model: llmModel };
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await callDirectorLlm({
          baseUrl,
          apiKey,
          model: llmModel,
          systemPrompt,
          userMessage,
          cacheScope: `director-outline-${locale}`,
          maxTokens: 2400,
          repairHint:
            attempt === 1
              ? "Your previous response was not valid JSON with a non-empty chapters array. Return ONLY a strict JSON object with styleNote, chapters, and suggestedElements."
              : undefined,
        });
        if (!result.ok) {
          return toDirectorLlmErrorResponse(result.status, result.error, locale);
        }
        lastMeta = { model: result.model, usage: result.usage, fallbackUsed: result.fallbackUsed };
        const candidate = parseJsonObject(result.raw);
        if (candidate && Array.isArray(candidate.chapters) && candidate.chapters.length > 0) {
          parsed = candidate;
          break;
        }
      }

      if (!parsed) {
        return NextResponse.json(
          { error: "AI Director returned malformed outline JSON after retry." },
          { status: 502 },
        );
      }

      const normalized = normalizeOutline(parsed, chapterCount, targetDuration, locale);
      if (normalized.chapters.length === 0) {
        return NextResponse.json(
          { error: "AI Director outline contained no valid chapters." },
          { status: 502 },
        );
      }

      return NextResponse.json({
        mode: "outline",
        chapters: normalized.chapters,
        suggestedElements: normalized.suggestedElements,
        styleNote: hasOutlineStyleLock
          ? verbatimOutlineStyle
          : normalized.styleNote || verbatimOutlineStyle,
        model: lastMeta.model,
        usage: lastMeta.usage,
        fallbackUsed: lastMeta.fallbackUsed,
      });
    }

    // ---------- MODE 2: Single Chapter Shot Expansion (6-12 shots, locked @Elements) ----------
    if (mode === "chapter_shots") {
      const ch = body.chapter ?? {};
      const chIndex = typeof ch.index === "number" ? ch.index : 0;
      const chDuration = Math.max(15, Math.min(120, Number(ch.targetDuration ?? body.targetDuration) || 60));
      const lockedList =
        Array.isArray(body.lockedElements) && body.lockedElements.length > 0
          ? body.lockedElements
          : Array.isArray(body.elements)
            ? body.elements
            : [];
      const lockedBlock =
        lockedList.length > 0
          ? lockedList
              .map(
                (e) =>
                  `- @${e.handle} [${e.kind || "character"}] (${e.name})${e.voiceActorId ? ` [voice:${e.voiceActorId}]` : ""}: ${e.description}`,
              )
              .join("\n")
          : "None";

      const prefClipDur = Math.max(3, Math.min(30, Math.round(Number(body.clipDuration) || 6)));
      const targetShotCount = Math.max(
        3,
        Math.min(12, Math.round(chDuration / Math.max(4, Math.min(15, prefClipDur)))),
      );
      const defaultModelHint = prefClipDur > 8 ? "seedance-2.5" : "veo-3.1-lite";

      const systemPrompt = `You are the AI Director for Urlaach Studio expanding ONE chapter (~${chDuration}s) of a multi-chapter video into ${targetShotCount} cohesive shots (target ~${prefClipDur}s per clip; prefer "${defaultModelHint}" for ${prefClipDur}s clips).
Output ONLY valid JSON matching:
{
  "shots": [
    {
      "title": "${locale === "en" ? "Shot 1" : "Үзэгдэл 1"}",
      "duration": 4 | 5 | 6 | 8,
      "prompt": "Detailed cinematic English image/video prompt (framing, action, lighting, camera move, zero text/watermarks). MUST include exact @handle tokens from the Locked World Elements whenever those characters, locations, props, or styles appear.",
      "subtitle": "Fluent, natural spoken ${locale === "en" ? "English" : "Mongolian"} dialogue or narration line for this shot.",
      "modelId": "veo-3.1-lite" | "veo-3.1-fast" | "wan-3" | "seedance-2.5",
      "voiceActorId": "Optional voiceActorId matching the speaking character or narrator from the locked elements"
    }
  ]
}
Strict rules:
- ${USER_CREATIVE_LOCK_RULE}
- Produce ${Math.max(3, targetShotCount - 2)} to ${Math.min(12, targetShotCount + 2)} shots whose total duration stays close to ${chDuration}s.
- Keep visual continuity strictly locked to the provided @Elements and Mandatory Locked Visual Style—never alter the chosen visual medium, style, tone, character faces, outfits, or environments.
- If a previous chapter summary or final shot is provided, transition naturally into Shot 1.
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const verbatimChapterStyle = resolveVerbatimLockedStyle(body);

      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        `Format: ${body.format || "short_film"}`,
        `Aspect Ratio: ${body.aspectRatio || "16:9"}`,
        `Locale: ${locale}`,
        `Chapter #${chIndex + 1}: ${ch.title || `Chapter ${chIndex + 1}`}`,
        `Chapter Target Duration: ${chDuration}s`,
        `Chapter Beat Summary:\n${ch.summary || body.concept || ""}`,
        verbatimChapterStyle
          ? `MANDATORY LOCKED VISUAL STYLE (FORBIDDEN TO ALTER — EMBED IN EVERY SHOT PROMPT):\n${verbatimChapterStyle}`
          : "",
        `Locked World @Elements (auto-carried):\n${lockedBlock}`,
        body.previousChapterSummary
          ? `Previous Chapter Summary:\n${body.previousChapterSummary}`
          : "",
        body.continuityFromPrev && body.previousLastShotPrompt
          ? `Previous Chapter Final Shot (continue lighting/framing smoothly in Shot 1):\n${body.previousLastShotPrompt}`
          : "",
        body.conversationMemory
          ? `Chat Mode Conversation Memory:\n${boundMemoryPreserveEdges(body.conversationMemory, 16000)}`
          : "",
        body.agentMemory?.trim() ? body.agentMemory.trim().slice(0, 3000) : "",
        body.script ? `Reference Project Concept / Script Excerpt:\n${body.script.slice(0, 6000)}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      let shots: DirectorShot[] = [];
      let trimmedShotCount = 0;
      let lastMeta: { model: string; usage?: unknown; fallbackUsed?: boolean } = { model: llmModel };
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await callDirectorLlm({
          baseUrl,
          apiKey,
          model: llmModel,
          systemPrompt,
          userMessage,
          cacheScope: `director-ch-${locale}`,
          maxTokens: 2600,
          repairHint:
            attempt === 1
              ? "Your previous response was not valid JSON with a non-empty shots array. Output ONLY a JSON object with a valid shots array."
              : undefined,
        });
        if (!result.ok) {
          return toDirectorLlmErrorResponse(result.status, result.error, locale);
        }
        lastMeta = { model: result.model, usage: result.usage, fallbackUsed: result.fallbackUsed };
        const candidate = parseJsonObject(result.raw);
        if (candidate) {
          const norm = normalizeShots(candidate.shots, locale);
          if (norm.length > 0) {
            shots = fitShotDurationsToBudget(norm, chDuration, { minShotSec: 3 });
            trimmedShotCount = Math.max(0, norm.length - shots.length);
            break;
          }
        }
      }

      if (shots.length === 0) {
        return NextResponse.json(
          { error: "AI Director returned no valid shots for this chapter after retry." },
          { status: 502 },
        );
      }

      return NextResponse.json({
        mode: "chapter_shots",
        shots,
        ...(trimmedShotCount > 0 ? { trimmedShotCount } : {}),
        model: lastMeta.model,
        usage: lastMeta.usage,
        fallbackUsed: lastMeta.fallbackUsed,
      });
    }

    // ---------- MODE 3 (Default): Legacy Single-Lane Short Video Shots (<= 180s) ----------
    const targetDuration = Math.max(4, Math.min(180, Number(body.targetDuration) || 8));
    const prefClipDur = Math.max(3, Math.min(30, Math.round(Number(body.clipDuration) || 5)));
    const preferredModel = prefClipDur > 8 ? "seedance-2.5" : "veo-3.1-lite";
    const elementsBlock =
      Array.isArray(body.elements) && body.elements.length > 0
        ? body.elements.map((e) => `- @${e.handle} (${e.name}): ${e.description}`).join("\n")
        : "None";

    const systemPrompt = `You are the AI Director for Urlaach Studio (Урлаач Студи).
Given a creative brief, content format, target duration, and script, output ONLY valid JSON matching:
{
  "suggestedElements": [
    {
      "kind": "character" | "location" | "prop" | "style" | "narrator" | "brand",
      "name": "Readable name in ${locale === "en" ? "English" : "Mongolian"}",
      "handle": "short_ascii_handle_without_at",
      "description": "EXACT locked visual traits in English: face, age, hair, hat/headwear, exact clothing/deel color & pattern, boots, animals/objects, and lighting."
    }
  ],
  "shots": [
    {
      "title": "Үзэгдэл 1" (or "Shot 1" if locale is "en"),
      "duration": ${prefClipDur},
      "prompt": "Detailed cinematic English image/video generation prompt describing framing, subject, wardrobe, environment, lighting, camera move, zero text/watermarks. MUST include the exact @handle tokens from suggestedElements/Saved @Elements AND repeat exact wardrobe/face/object consistency across EVERY shot.",
      "subtitle": "Concise, fluent natural spoken ${locale === "en" ? "English" : "Mongolian"} line that comfortably fits within this shot's exact duration (at most ~2.2 words per second).",
      "modelId": "veo-3.1-lite" | "veo-3.1-fast" | "wan-3" | "seedance-2.5"
    }
  ]
}
STRICT DURATION & VISUAL CONTINUITY RULES:
- HARD DURATION CAP: The sum of all shot durations MUST equal or be strictly <= ${targetDuration}s (NEVER exceed ${targetDuration}s). Keep subtitles concise so narration finishes comfortably inside each shot's exact duration.
- SINGLE LOCKED VISUAL WORLD (FORBIDDEN TO CHANGE DESIGNS BETWEEN SCENES): All shots MUST share the EXACT SAME characters (identical faces, hair, hats, clothing colors and garments), identical animals/objects/props, and the same coherent environment & time-of-day lighting. NEVER invent different characters, different outfits, or unrelated backgrounds from shot to shot.
- Target ~${prefClipDur} seconds per shot (using "${preferredModel}" when clips exceed 8s) and focus each shot on ONE clear visual beat.
${USER_CREATIVE_LOCK_RULE}
${MONGOLIAN_SUBTITLE_RULES}`;

    const verbatimShotsStyle = resolveVerbatimLockedStyle(body);

    const userMessage = [
      `Project: ${body.projectName || "Urlaach Project"}`,
      `Format: ${body.format || "commercial_ad"}`,
      `Aspect Ratio: ${body.aspectRatio || "9:16"}`,
      `Resolution: ${body.resolution || "1080p"} | Dynamic Range: ${body.dynamicRange || "standard"}`,
      `Preferred Clip Duration: ${prefClipDur}s`,
      `Target Total Duration: ${targetDuration}s`,
      `Locale: ${locale}`,
      verbatimShotsStyle
        ? `MANDATORY LOCKED VISUAL STYLE (FORBIDDEN TO ALTER — EMBED IN EVERY SHOT PROMPT):\n${verbatimShotsStyle}`
        : "",
      `Concept: ${body.concept || ""}`,
      body.conversationMemory
        ? `Chat Mode Conversation Memory (honor every detail, tone, character, and constraint agreed with the user):\n${boundMemoryPreserveEdges(body.conversationMemory, 32000)}`
        : "",
      body.agentMemory?.trim() ? body.agentMemory.trim().slice(0, 3000) : "",
      `Script / Voiceover:\n${(body.script || "").slice(0, 10000)}`,
      `Saved @Elements:\n${elementsBlock}`,
    ].join("\n\n");

    let shots: DirectorShot[] = [];
    let trimmedShotCount = 0;
    let suggestedElements: SuggestedElement[] = [];
    let lastMeta: { model: string; usage?: unknown; fallbackUsed?: boolean } = { model: llmModel };
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await callDirectorLlm({
        baseUrl,
        apiKey,
        model: llmModel,
        systemPrompt,
        userMessage,
        cacheScope: `director-shots-${locale}`,
        maxTokens: 2200,
        repairHint:
          attempt === 1
            ? "Return ONLY a valid JSON object containing a non-empty shots array."
            : undefined,
      });
      if (!result.ok) {
        return toDirectorLlmErrorResponse(result.status, result.error, locale);
      }
      lastMeta = { model: result.model, usage: result.usage, fallbackUsed: result.fallbackUsed };
      const candidate = parseJsonObject(result.raw);
      if (candidate) {
        const norm = normalizeShots(candidate.shots, locale);
        if (norm.length > 0) {
          shots = fitShotDurationsToBudget(norm, targetDuration, { minShotSec: 3 });
          trimmedShotCount = Math.max(0, norm.length - shots.length);
          suggestedElements = normalizeOutline(candidate, 1, targetDuration, locale).suggestedElements;
          break;
        }
      }
    }

    return NextResponse.json({
      mode: "shots",
      shots,
      suggestedElements,
      ...(trimmedShotCount > 0 ? { trimmedShotCount } : {}),
      model: lastMeta.model,
      usage: lastMeta.usage,
      fallbackUsed: lastMeta.fallbackUsed,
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
        ? "Director request failed. Please try again."
        : "Найруулагчийн хүсэлт амжилтгүй боллоо. Дахин оролдоно уу.";
    const message = caught instanceof Error && caught.message ? caught.message : fallback;
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
