import { createHash } from "node:crypto";

import { getAgentModel, isAllowedAgentModel } from "@/generation/catalog/agent-models";
import { toAuthorizationHeader } from "@/generation/credentials";

export type AgentUsage = {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  /** Null when an unrecognized custom env model ID is used so pricing is never fabricated. */
  estCostUsd: number | null;
  cacheHit: boolean;
};

type CacheEntry = {
  value: string;
  usage: AgentUsage;
  model: string;
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 120;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_HISTORY_MESSAGES = 10;
const MAX_TOTAL_HISTORY_CHARS = 9_000;
const MAX_SINGLE_MSG_CHARS = 3_500;

const responseCache = new Map<string, CacheEntry>();

function pruneCache() {
  const now = Date.now();
  for (const [k, entry] of responseCache) {
    if (entry.expiresAt <= now) responseCache.delete(k);
  }
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (!oldestKey) break;
    responseCache.delete(oldestKey);
  }
}

export function buildAgentCacheKey(parts: Record<string, unknown>): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
}

export function getCachedAgentResponse(key: string): {
  content: string;
  model: string;
  usage: AgentUsage;
} | null {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  // Refresh LRU recency
  responseCache.delete(key);
  responseCache.set(key, hit);
  return {
    content: hit.value,
    model: hit.model,
    usage: {
      promptTokens: 0,
      completionTokens: 0,
      cachedTokens: hit.usage.promptTokens || hit.usage.cachedTokens,
      estCostUsd: 0,
      cacheHit: true,
    },
  };
}

export function setCachedAgentResponse(
  key: string,
  model: string,
  content: string,
  usage: AgentUsage,
): void {
  if (!content.trim()) return;
  pruneCache();
  responseCache.set(key, {
    value: content,
    model,
    usage,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

/**
 * Prevents token burn by capping turn count, per-message size, and total character budget
 * while always preserving the newest user request intact.
 */
export function trimConversationForBudget(messages: readonly ChatTurn[]): ChatTurn[] {
  const tail = messages.slice(-MAX_HISTORY_MESSAGES).map((m) => ({
    role: m.role,
    content: m.content.trim().slice(0, MAX_SINGLE_MSG_CHARS),
  }));

  const kept: ChatTurn[] = [];
  let totalChars = 0;
  for (let i = tail.length - 1; i >= 0; i--) {
    const msg = tail[i]!;
    if (kept.length > 0 && totalChars + msg.content.length > MAX_TOTAL_HISTORY_CHARS) {
      break;
    }
    kept.unshift(msg);
    totalChars += msg.content.length;
  }
  return kept;
}

/**
 * Structures messages so the static invariant system prompt sits FIRST with
 * OpenRouter/provider `cache_control: { type: "ephemeral" }` prefix caching,
 * while dynamic project context sits AFTER the cached block so switching projects
 * never invalidates the cached prefix.
 */
export function buildCachedMessages(params: {
  staticSystemPrompt: string;
  dynamicContext?: string;
  turns: readonly ChatTurn[];
  repairHint?: string;
}) {
  const out: Array<Record<string, unknown>> = [
    {
      role: "system",
      content: [
        {
          type: "text",
          text: params.staticSystemPrompt,
          cache_control: { type: "ephemeral" },
        },
      ],
    },
  ];
  if (params.dynamicContext?.trim()) {
    out.push({ role: "system", content: params.dynamicContext.trim() });
  }
  for (const turn of params.turns) {
    out.push({ role: turn.role, content: turn.content });
  }
  if (params.repairHint) {
    out.push({ role: "user", content: params.repairHint });
  }
  return out;
}

function computeUsage(
  modelId: string,
  rawUsage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  },
): AgentUsage {
  const promptTokens = Number(rawUsage?.prompt_tokens ?? 0) || 0;
  const completionTokens = Number(rawUsage?.completion_tokens ?? 0) || 0;
  const cachedTokens = Number(rawUsage?.prompt_tokens_details?.cached_tokens ?? 0) || 0;

  if (!isAllowedAgentModel(modelId)) {
    return {
      promptTokens,
      completionTokens,
      cachedTokens,
      estCostUsd: null,
      cacheHit: false,
    };
  }

  const entry = getAgentModel(modelId);
  const billableInput = Math.max(0, promptTokens - cachedTokens);
  const cost =
    (billableInput / 1_000_000) * entry.inputPerM +
    (cachedTokens / 1_000_000) * entry.cacheReadPerM +
    (completionTokens / 1_000_000) * entry.outputPerM;
  return {
    promptTokens,
    completionTokens,
    cachedTokens,
    estCostUsd: Number(cost.toFixed(6)),
    cacheHit: false,
  };
}

/**
 * Calls OpenRouter with bounded timeout, prompt-prefix caching headers, exact-response
 * caching (0 tokens on repeat requests), and safe single fallback from `:batch` to its
 * verified real-time twin ONLY if OpenRouter rejects `:batch` for synchronous chat.
 */
export async function callOpenRouterAgent(params: {
  baseUrl: string;
  apiKey: string;
  requestedModelId: string;
  staticSystemPrompt: string;
  dynamicContext?: string;
  turns: readonly ChatTurn[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
  cacheScope?: string;
  repairHint?: string;
  title?: string;
}): Promise<
  | {
      ok: true;
      content: string;
      model: string;
      requestedModel: string;
      fallbackUsed: boolean;
      usage: AgentUsage;
    }
  | { ok: false; status: number; error: string }
> {
  const knownEntry = getAgentModel(params.requestedModelId);
  const effectiveRequestedId = params.requestedModelId?.trim() || knownEntry.id;
  const isEnvCustom = effectiveRequestedId !== knownEntry.id;
  const entry = isEnvCustom
    ? { ...knownEntry, id: effectiveRequestedId, realtimeFallbackId: undefined }
    : knownEntry;
  const trimmedTurns = trimConversationForBudget(params.turns);
  const maxTokens = Math.max(256, Math.min(4096, params.maxTokens ?? 2200));
  const timeoutMs = params.timeoutMs ?? 45_000;

  // Check exact-response server cache before spending ANY token
  const temperature = params.temperature ?? 0.5;
  const cacheKey = params.repairHint
    ? null
    : buildAgentCacheKey({
        scope: params.cacheScope ?? "chat",
        model: entry.id,
        json: Boolean(params.jsonMode),
        temperature,
        maxTokens,
        sys: createHash("sha1").update(params.staticSystemPrompt).digest("hex").slice(0, 12),
        ctx: params.dynamicContext ?? "",
        turns: trimmedTurns,
      });

  if (cacheKey) {
    const cached = getCachedAgentResponse(cacheKey);
    if (cached) {
      return {
        ok: true,
        content: cached.content,
        model: cached.model,
        requestedModel: entry.id,
        fallbackUsed: cached.model !== entry.id,
        usage: cached.usage,
      };
    }
  }

  const messages = buildCachedMessages({
    staticSystemPrompt: params.staticSystemPrompt,
    dynamicContext: params.dynamicContext,
    turns: trimmedTurns,
    repairHint: params.repairHint,
  });

  const attemptIds = entry.realtimeFallbackId
    ? [entry.id, entry.realtimeFallbackId]
    : [entry.id];

  let lastStatus = 500;
  let lastError = "Agent request failed";

  for (let i = 0; i < attemptIds.length; i++) {
    const modelId = attemptIds[i]!;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${params.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: toAuthorizationHeader(params.apiKey),
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": params.title || "Urlaach Studio Lead Agent",
        },
        body: JSON.stringify({
          model: modelId,
          temperature,
          max_tokens: maxTokens,
          // Keep reasoning effort bounded on conversational turns so reasoning models
          // (e.g., MiMo Pro, DeepSeek, GPT-6) never exhaust max_tokens in hidden reasoning
          // and return an empty visible reply.
          ...(!params.jsonMode ? { reasoning: { effort: "low" } } : {}),
          ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
          messages,
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        lastStatus = res.status;
        lastError = `OpenRouter error (${res.status}): ${errText.slice(0, 300)}`;
        // Only fall back from :batch -> real-time twin on endpoint/mode rejection errors
        const canFallback =
          i === 0 &&
          attemptIds.length > 1 &&
          (res.status === 400 || res.status === 404 || res.status === 422);
        if (canFallback) continue;
        return { ok: false, status: lastStatus, error: lastError };
      }

      const payload = (await res.json()) as {
        choices?: Array<{
          message?: { content?: string | Array<{ type?: string; text?: string }> | null };
          finish_reason?: string;
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          prompt_tokens_details?: { cached_tokens?: number };
        };
      };
      const rawMsgContent = payload.choices?.[0]?.message?.content;
      const content =
        typeof rawMsgContent === "string"
          ? rawMsgContent.trim()
          : Array.isArray(rawMsgContent)
            ? rawMsgContent
                .map((p) => (typeof p?.text === "string" ? p.text : ""))
                .join("")
                .trim()
            : "";
      const usage = computeUsage(modelId, payload.usage);

      if (!content) {
        return {
          ok: false,
          status: 502,
          error:
            "Загвараас хоосон хариу ирлээ. Дахин оролдох эсвэл өөр удирдагч загвар сонгоно уу.",
        };
      }

      if (cacheKey) {
        setCachedAgentResponse(cacheKey, modelId, content, usage);
      }

      return {
        ok: true,
        content,
        model: modelId,
        requestedModel: entry.id,
        fallbackUsed: i > 0,
        usage,
      };
    } catch (caught) {
      const isAbort = caught instanceof Error && caught.name === "AbortError";
      return {
        ok: false,
        status: isAbort ? 504 : 500,
        error: isAbort
          ? "Хариу хүлээх хугацаа хэтэрлээ. Дахин оролдоно уу."
          : caught instanceof Error
            ? caught.message
            : "Agent request failed",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}
