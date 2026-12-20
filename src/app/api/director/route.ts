import { NextResponse } from "next/server";

import { VOICE_CAST } from "@/audio/voice-cast";
import { callOpenRouterAgent } from "@/generation/agent-cache";
import {
  DEFAULT_AGENT_MODEL_ID,
  isAllowedAgentModel,
} from "@/generation/catalog/agent-models";
import { clampDurationForModel } from "@/generation/catalog/openrouter-models";
import { resolveOpenRouterAuth } from "@/generation/server-auth";
import type { ElementKind } from "@/generation/stores/elements";

type DirectorMode = "shots" | "outline" | "chapter_shots" | "revise_shot";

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
  aspectRatio?: string;
  concept?: string;
  script?: string;
  /** Full conversation memory transferred seamlessly from Chat Mode Assistant. */
  conversationMemory?: string;
  elements?: DirectorElementInput[];
  lockedElements?: DirectorElementInput[];
  styleNote?: string;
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

  const rawElements = Array.isArray(parsed.suggestedElements) ? parsed.suggestedElements : [];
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
    staticSystemPrompt: params.systemPrompt,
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

const MONGOLIAN_SUBTITLE_RULES =
  `Mongolian subtitle quality rules: write natural, active spoken Mongolian; minimize passive "-гд-" and abstract "-лт" nominalizations; never place a comma before "харин" (end the previous sentence with "." and start "Харин ..."); use standard double quotes "..." (never «...»); keep each subtitle comfortable to speak within its shot duration (~3 words/sec).`;

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const body = (await request.json()) as DirectorRequestBody;
    const mode: DirectorMode =
      body.mode === "outline" ||
      body.mode === "chapter_shots" ||
      body.mode === "revise_shot"
        ? body.mode
        : "shots";
    const locale: "mn" | "en" = body.locale === "en" ? "en" : "mn";
    const envModel = process.env.OPENROUTER_LLM_MODEL?.trim();
    // Explicit UI picker choice takes precedence when allowlisted; otherwise honor
    // operator env override `OPENROUTER_LLM_MODEL` before falling back to studio default.
    const llmModel = isAllowedAgentModel(body.agentModelId)
      ? body.agentModelId
      : envModel || DEFAULT_AGENT_MODEL_ID;

    const voiceCatalogHint = VOICE_CAST.slice(0, 10)
      .map((v) => `${v.id} (${v.labelEn})`)
      .join(", ");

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
- Set regenerateTarget to "keyframe" if visuals/lighting/framing/character appearance changed; "video" if only camera/motion pacing changed and the keyframe can stay; "voice" if only narration/subtitle changed.
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        body.styleNote ? `Locked Style Note: ${body.styleNote}` : "",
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
      const duration = clampShotDuration(parsed.duration ?? shot.duration ?? 8, effectiveModelId);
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

      return NextResponse.json({
        title,
        duration,
        prompt,
        subtitle,
        regenerateTarget,
        agentReplyMn,
        agentReplyEn,
      });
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
- Produce exactly ${chapterCount} chapters whose targetDuration values sum close to ${targetDuration}s (each 45-75s).
- Extract 3 to 7 high-value recurring @Elements adapted to the chosen genre (always include a narrator or lead character + primary location + style element).
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        `Format / Genre: ${body.format || "short_film"}`,
        `Aspect Ratio: ${body.aspectRatio || "16:9"}`,
        `Target Total Duration: ${targetDuration}s (${chapterCount} chapters)`,
        `Locale: ${locale}`,
        `Core Idea:\n${(body.concept || "").slice(0, 6000)}`,
        body.conversationMemory
          ? `Chat Mode Conversation Memory (honor every detail, tone, character, and constraint agreed with the user):\n${boundMemoryPreserveEdges(body.conversationMemory, 32000)}`
          : "",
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
          return NextResponse.json({ error: result.error }, { status: result.status });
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
        styleNote: normalized.styleNote,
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

      const targetShotCount = Math.max(4, Math.min(12, Math.round(chDuration / 6)));

      const systemPrompt = `You are the AI Director for Urlaach Studio expanding ONE chapter (~${chDuration}s) of a multi-chapter video into ${targetShotCount} cohesive shots.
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
- Produce ${Math.max(3, targetShotCount - 2)} to ${Math.min(12, targetShotCount + 2)} shots whose total duration stays close to ${chDuration}s.
- Keep visual continuity locked to the provided @Elements and Global Style Note—never alter character faces, outfits, or environments unless an override @Element explicitly calls for it.
- If a previous chapter summary or final shot is provided, transition naturally into Shot 1.
- ${MONGOLIAN_SUBTITLE_RULES}`;

      const userMessage = [
        `Project: ${body.projectName || "Urlaach Project"}`,
        `Format: ${body.format || "short_film"}`,
        `Aspect Ratio: ${body.aspectRatio || "16:9"}`,
        `Locale: ${locale}`,
        `Chapter #${chIndex + 1}: ${ch.title || `Chapter ${chIndex + 1}`}`,
        `Chapter Target Duration: ${chDuration}s`,
        `Chapter Beat Summary:\n${ch.summary || body.concept || ""}`,
        body.styleNote ? `Locked Global Visual Style:\n${body.styleNote}` : "",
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
        body.script ? `Reference Project Concept / Script Excerpt:\n${body.script.slice(0, 6000)}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      let shots: DirectorShot[] = [];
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
          return NextResponse.json({ error: result.error }, { status: result.status });
        }
        lastMeta = { model: result.model, usage: result.usage, fallbackUsed: result.fallbackUsed };
        const candidate = parseJsonObject(result.raw);
        if (candidate) {
          const norm = normalizeShots(candidate.shots, locale);
          if (norm.length > 0) {
            shots = norm;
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
        model: lastMeta.model,
        usage: lastMeta.usage,
        fallbackUsed: lastMeta.fallbackUsed,
      });
    }

    // ---------- MODE 3 (Default): Legacy Single-Lane Short Video Shots (<= 180s) ----------
    const targetDuration = Math.max(4, Math.min(180, Number(body.targetDuration) || 8));
    const elementsBlock =
      Array.isArray(body.elements) && body.elements.length > 0
        ? body.elements.map((e) => `- @${e.handle} (${e.name}): ${e.description}`).join("\n")
        : "None";

    const systemPrompt = `You are the AI Director for Urlaach Studio (Урлаач Студи).
Given a creative brief, content format, target duration, and script, output ONLY valid JSON matching:
{
  "shots": [
    {
      "title": "Үзэгдэл 1" (or "Shot 1" if locale is "en"),
      "duration": 4 | 5 | 6 | 8,
      "prompt": "Detailed cinematic English image/video generation prompt describing framing, subject, wardrobe, environment, lighting, camera move, zero text/watermarks. Include @handle if relevant.",
      "subtitle": "Fluent, natural Mongolian subtitle line for this shot.",
      "modelId": "veo-3.1-lite" | "veo-3.1-fast" | "wan-3" | "seedance-2.5"
    }
  ]
}
Keep total shot durations close to ${targetDuration}s. Each shot should be 4-8 seconds and focus on ONE clear visual beat.
${MONGOLIAN_SUBTITLE_RULES}`;

    const userMessage = [
      `Project: ${body.projectName || "Urlaach Project"}`,
      `Format: ${body.format || "commercial_ad"}`,
      `Aspect Ratio: ${body.aspectRatio || "9:16"}`,
      `Target Total Duration: ${targetDuration}s`,
      `Locale: ${locale}`,
      `Concept: ${body.concept || ""}`,
      body.conversationMemory
        ? `Chat Mode Conversation Memory (honor every detail, tone, character, and constraint agreed with the user):\n${boundMemoryPreserveEdges(body.conversationMemory, 32000)}`
        : "",
      `Script / Voiceover:\n${(body.script || "").slice(0, 10000)}`,
      `Saved @Elements:\n${elementsBlock}`,
    ].join("\n\n");

    let shots: DirectorShot[] = [];
    let lastMeta: { model: string; usage?: unknown; fallbackUsed?: boolean } = { model: llmModel };
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await callDirectorLlm({
        baseUrl,
        apiKey,
        model: llmModel,
        systemPrompt,
        userMessage,
        cacheScope: `director-shots-${locale}`,
        maxTokens: 2000,
        repairHint:
          attempt === 1
            ? "Return ONLY a valid JSON object containing a non-empty shots array."
            : undefined,
      });
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      lastMeta = { model: result.model, usage: result.usage, fallbackUsed: result.fallbackUsed };
      const candidate = parseJsonObject(result.raw);
      if (candidate) {
        const norm = normalizeShots(candidate.shots, locale);
        if (norm.length > 0) {
          shots = norm;
          break;
        }
      }
    }

    return NextResponse.json({
      mode: "shots",
      shots,
      model: lastMeta.model,
      usage: lastMeta.usage,
      fallbackUsed: lastMeta.fallbackUsed,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Director failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
