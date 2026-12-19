import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { toAuthorizationHeader } from "@/generation/credentials";
import { resolveOpenRouterAuth } from "@/generation/server-auth";
import { resolveSafeStoragePath } from "@/generation/storage";

import {
  ELEVENLABS_VOICE_MAP,
  SHARED_KHALKHA_PHONETIC_ANCHOR,
  resolveActingState,
  resolveVoiceActor,
} from "./voice-cast";

const execFileAsync = promisify(execFile);

export type TTSProviderId = "openrouter" | "elevenlabs";

export type SynthesizeRequest = {
  text: string;
  voiceActorId?: string;
  actingStateId?: string;
  provider?: TTSProviderId;
  model?: string;
};

export type SynthesizeResult = {
  url: string;
  cached: boolean;
  provider: TTSProviderId;
  model: string;
  voice: string;
  phoneticRulesLoaded: number;
  phoneticSource: "duut-lab" | "builtin";
  durationSec: number | null;
};

type PhoneticRuleEntry = { instruction?: string; enabled?: boolean };
type LoadedPhonetics = {
  source: "duut-lab" | "builtin";
  shortVowels: Record<string, PhoneticRuleEntry>;
  diphthongs: Record<string, PhoneticRuleEntry>;
  properNouns: Record<string, PhoneticRuleEntry>;
  targetedWords: Record<string, PhoneticRuleEntry>;
  suffixRules: Record<string, PhoneticRuleEntry>;
  phraseRules: Record<string, PhoneticRuleEntry>;
  particleRules: Record<string, PhoneticRuleEntry>;
  numeralInstruction: string;
};

const DEFAULT_OPENROUTER_TTS_MODEL = "openai/gpt-audio-mini";
const DEFAULT_ELEVENLABS_MODEL = "eleven_v4";

const OPENROUTER_VOICE_MAP: Readonly<Record<string, string>> = {
  Kore: "coral",
  Aoede: "shimmer",
  Vindemiatrix: "sage",
  Zephyr: "alloy",
  Sulafat: "coral",
  Leda: "shimmer",
  Puck: "alloy",
  Algieba: "echo",
  Algenib: "ash",
  Enceladus: "verse",
  Charon: "onyx",
  Orus: "ash",
  Fenrir: "onyx",
};
const MAX_TEXT_CHARS = 2400;
const REQUEST_TIMEOUT_MS = 90_000;
const MAX_ATTEMPTS = 3;

const BUILTIN_DIPHTHONGS: Record<string, PhoneticRuleEntry> = {
  ой: { instruction: "Pronounce diphthong 'ой' [ɔi] clearly with distinct [i] offglide in all positions." },
  ай: { instruction: "Pronounce diphthong 'ай' [ai] clearly with distinct [i] offglide." },
  уй: { instruction: "Pronounce diphthong 'уй' [ʊi] clearly with distinct [i] offglide." },
  үй: { instruction: "Pronounce diphthong 'үй' [ui] clearly with distinct [i] offglide." },
  эй: { instruction: "Pronounce diphthong 'эй' [ei] clearly with distinct [i] offglide." },
};

const BUILTIN_SHORT_VOWELS: Record<string, PhoneticRuleEntry> = {
  нь: {
    instruction:
      "CRITICAL PHONETIC MANDATE FOR 'нь': Pronounce softly as palatalized nasal [nʲ] attached to the preceding word; never as 'наа'.",
  },
  чоно: {
    instruction:
      "CRITICAL OPEN VOWEL INTEGRITY: 'чоно' [tʃʰɔ.nɔ] ends in a short unstressed single vowel; never elongate into 'чоноо'.",
  },
  буга: {
    instruction:
      "CRITICAL SHORT VOWEL: 'буга' stresses the first syllable with a crisp short final 'а'; never elongate into 'бугаа'.",
  },
  холч: {
    instruction:
      "PRONUNCIATION MANDATE: 'холч' has a strict short single [ɔ] vowel; never lengthen into 'хоолч'.",
  },
};

let cachedPhonetics: LoadedPhonetics | null = null;

function defaultDuutLabDir(): string {
  return process.env.DUUT_LAB_DIR?.trim() || path.join(os.homedir(), "Documents", "Duut lab");
}

async function readJsonSafe(filePath: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(filePath, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function asRuleMap(value: unknown): Record<string, PhoneticRuleEntry> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, PhoneticRuleEntry>;
}

/**
 * Loads Duut Lab's phonetic protection dictionary if present on disk, with a
 * clean self-contained fallback so Urlaach Studio remains portable.
 */
async function loadPhonetics(): Promise<LoadedPhonetics> {
  if (cachedPhonetics) return cachedPhonetics;

  const duutDir = defaultDuutLabDir();
  const baseJson = await readJsonSafe(path.join(duutDir, "config", "phonetic_rules.json"));

  if (!baseJson) {
    cachedPhonetics = {
      source: "builtin",
      shortVowels: BUILTIN_SHORT_VOWELS,
      diphthongs: BUILTIN_DIPHTHONGS,
      properNouns: {},
      targetedWords: {},
      suffixRules: {},
      phraseRules: {},
      particleRules: {},
      numeralInstruction: "",
    };
    return cachedPhonetics;
  }

  const targetedWords = { ...asRuleMap(baseJson.targeted_word_rules) };
  const phraseRules = { ...asRuleMap(baseJson.phrase_pronunciation_rules) };

  const learned = await readJsonSafe(path.join(duutDir, "knowledge", "learned_phonetics.json"));
  if (learned) {
    for (const [k, rule] of Object.entries(asRuleMap(learned.targeted_word_rules))) {
      if (rule && rule.enabled !== false) targetedWords[k] = rule;
    }
    for (const [k, rule] of Object.entries(asRuleMap(learned.phrase_pronunciation_rules))) {
      if (rule && rule.enabled !== false) phraseRules[k] = rule;
    }
  }

  cachedPhonetics = {
    source: "duut-lab",
    shortVowels: asRuleMap(baseJson.short_vowel_minimal_pairs),
    diphthongs: asRuleMap(baseJson.diphthong_preservation_rules),
    properNouns: asRuleMap(baseJson.proper_nouns_dictionary),
    targetedWords,
    suffixRules: asRuleMap(baseJson.suffix_pronunciation_rules),
    phraseRules,
    particleRules: asRuleMap(baseJson.particle_pronunciation_rules),
    numeralInstruction:
      typeof baseJson.numeral_instruction === "string" ? baseJson.numeral_instruction : "",
  };
  return cachedPhonetics;
}

export function buildPhoneticMandates(text: string, rules: LoadedPhonetics): string[] {
  const mandates: string[] = [];
  const push = (m?: string) => {
    const clean = (m ?? "").trim();
    if (clean && !mandates.includes(clean)) mandates.push(clean);
  };

  const lower = text.toLowerCase();
  const words = text.match(/[\p{L}\p{N}-]+/gu) ?? [];
  const wordsLower = words.map((w) => w.toLowerCase());

  for (const [particle, rule] of Object.entries(rules.particleRules)) {
    const esc = particle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, "iu").test(text)) {
      push(rule.instruction);
    }
  }

  for (const [key, rule] of Object.entries(rules.targetedWords)) {
    const k = key.toLowerCase();
    if (wordsLower.some((w) => w === k || w.startsWith(k))) push(rule.instruction);
  }

  for (const [suffix, rule] of Object.entries(rules.suffixRules)) {
    const s = suffix.toLowerCase();
    if (wordsLower.some((w) => w.length > s.length && w.endsWith(s))) push(rule.instruction);
  }

  for (const [phrase, rule] of Object.entries(rules.phraseRules)) {
    if (lower.includes(phrase.toLowerCase())) push(rule.instruction);
  }

  if (/\d/.test(text) && rules.numeralInstruction) push(rules.numeralInstruction);

  for (const [dip, rule] of Object.entries(rules.diphthongs)) {
    const hits = wordsLower.filter((w) => w.includes(dip) && !w.startsWith("http") && w.length >= 2);
    if (hits.length > 0 && rule.instruction) {
      const sample = [...new Set(hits)].slice(0, 4).map((w) => `'${w}'`).join(", ");
      push(`${rule.instruction} (Detected in cue: ${sample}).`);
    }
  }

  for (const [key, rule] of Object.entries(rules.shortVowels)) {
    const k = key.toLowerCase();
    if (k.includes(" ")) {
      if (lower.includes(k)) push(rule.instruction);
      continue;
    }
    if (wordsLower.some((w) => w === k || w.startsWith(k))) push(rule.instruction);
  }

  for (const [key, rule] of Object.entries(rules.properNouns)) {
    const k = key.toLowerCase();
    if (wordsLower.some((w) => w === k || w.startsWith(k))) push(rule.instruction);
  }

  // Ariunzandan orthoepy: Б vs В and Ж/Ч/Ш back-vowel depth
  if (wordsLower.some((w) => w.includes("в") && !w.startsWith("http"))) {
    push(
      "ARIUNZANDAN ORTHOEPY (Б vs В): Keep bilabial plosive 'Б' [p]/[b] distinct from labiodental fricative 'В' [w]/[v].",
    );
  }
  if (wordsLower.some((w) => /[жчш]и/u.test(w) && /[аоуяёы]/u.test(w))) {
    push(
      "ARIUNZANDAN ORTHOEPY (Ж, Ч, Ш): Articulate 'Ж' as [dʒ], 'Ч' as [tʃʰ], 'Ш' as [ʃ] with deep retracted 'и' [ɪ] in back-vowel roots.",
    );
  }

  return mandates;
}

export async function getTTSCapabilities() {
  let openrouterConfigured = false;
  try {
    await resolveOpenRouterAuth();
    openrouterConfigured = true;
  } catch {
    openrouterConfigured = false;
  }
  const elevenlabsConfigured = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const phonetics = await loadPhonetics();
  const totalRules =
    Object.keys(phonetics.shortVowels).length +
    Object.keys(phonetics.diphthongs).length +
    Object.keys(phonetics.properNouns).length +
    Object.keys(phonetics.targetedWords).length +
    Object.keys(phonetics.phraseRules).length;

  return {
    openrouterConfigured,
    elevenlabsConfigured,
    defaultProvider: "openrouter" as TTSProviderId,
    defaultModel: process.env.OPENROUTER_TTS_MODEL?.trim() || DEFAULT_OPENROUTER_TTS_MODEL,
    phoneticSource: phonetics.source,
    phoneticRuleCount: totalRules,
  };
}

function buildCacheKey(params: {
  text: string;
  provider: TTSProviderId;
  model: string;
  voice: string;
  instructions: string;
}): string {
  const h = createHash("sha256");
  h.update("urlaach-tts-v1\x1f");
  h.update(params.provider + "\x1f");
  h.update(params.model + "\x1f");
  h.update(params.voice + "\x1f");
  h.update(params.text.trim() + "\x1f");
  h.update(params.instructions.trim());
  return h.digest("hex").slice(0, 16);
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function probeDurationSec(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", filePath],
      { timeout: 10_000 },
    );
    const val = Number.parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : null;
  } catch {
    return null;
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  label: string,
): Promise<Response> {
  let lastError: Error | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const resp = await fetch(url, { ...init, signal: controller.signal });
      if (resp.ok) return resp;
      if ((resp.status === 429 || resp.status >= 500) && attempt < MAX_ATTEMPTS - 1) {
        const delayMs = 1500 * 2 ** attempt + Math.floor(Math.random() * 400);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      const errBody = await resp.text().catch(() => "");
      throw new Error(`${label} HTTP ${resp.status}: ${errBody.slice(0, 220) || "Request failed"}`);
    } catch (caught) {
      lastError = caught instanceof Error ? caught : new Error(String(caught));
      if (attempt < MAX_ATTEMPTS - 1 && !lastError.message.includes("HTTP 4")) {
        const delayMs = 1500 * 2 ** attempt + Math.floor(Math.random() * 400);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new Error(`${label} request failed`);
}

function isRiffWav(bytes: Buffer): boolean {
  return (
    bytes.byteLength >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WAVE"
  );
}

/**
 * Converts raw 24 kHz 16-bit mono PCM (or WAV) to clean metadata-stripped
 * 48 kHz stereo WAV atomically so `assemble_master.py` consumes it directly.
 */
async function renderCleanStereoWav(rawAudio: Buffer, finalPath: string): Promise<void> {
  const token = randomUUID().slice(0, 10);
  const isWav = isRiffWav(rawAudio);
  const srcPath = path.join(os.tmpdir(), `urlaach-tts-raw-${token}.${isWav ? "wav" : "pcm"}`);
  const tmpOut = `${finalPath}.${token}.tmp.wav`;

  try {
    await writeFile(srcPath, rawAudio);
    const inputArgs = isWav
      ? ["-i", srcPath]
      : ["-f", "s16le", "-ar", "24000", "-ac", "1", "-i", srcPath];

    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        ...inputArgs,
        "-ar",
        "48000",
        "-ac",
        "2",
        "-c:a",
        "pcm_s16le",
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-fflags",
        "+bitexact",
        "-flags:a",
        "+bitexact",
        tmpOut,
      ],
      { timeout: 60_000 },
    );

    await rename(tmpOut, finalPath);
  } finally {
    await unlink(srcPath).catch(() => {});
    await unlink(tmpOut).catch(() => {});
  }
}

export async function synthesizeSpeech(req: SynthesizeRequest): Promise<SynthesizeResult> {
  const text = (req.text ?? "").trim();
  if (!text) throw new Error("Subtitle/dialogue text is required for voice synthesis.");
  if (text.length > MAX_TEXT_CHARS) {
    throw new Error(`Text exceeds ${MAX_TEXT_CHARS} character limit for a single shot.`);
  }

  const provider: TTSProviderId = req.provider === "elevenlabs" ? "elevenlabs" : "openrouter";
  const actor = resolveVoiceActor(req.voiceActorId);
  const acting = resolveActingState(req.actingStateId);
  const phonetics = await loadPhonetics();
  const mandates = buildPhoneticMandates(text, phonetics);

  const instructions = [
    SHARED_KHALKHA_PHONETIC_ANCHOR,
    actor.actingInstruction,
    acting.directive,
    ...mandates,
  ].join("\n\n");

  const model =
    req.model?.trim() ||
    (provider === "elevenlabs"
      ? process.env.ELEVENLABS_TTS_MODEL?.trim() || DEFAULT_ELEVENLABS_MODEL
      : process.env.OPENROUTER_TTS_MODEL?.trim() || DEFAULT_OPENROUTER_TTS_MODEL);

  const voice =
    provider === "elevenlabs"
      ? ELEVENLABS_VOICE_MAP[actor.baseVoice] ?? ELEVENLABS_VOICE_MAP.Kore!
      : OPENROUTER_VOICE_MAP[actor.baseVoice] ?? (actor.gender === "male" ? "ash" : "coral");

  const cacheKey = buildCacheKey({ text, provider, model, voice, instructions });
  const filename = `tts-${cacheKey}.wav`;
  const outputsDir = resolveSafeStoragePath(["outputs"]);
  const jobsDir = resolveSafeStoragePath(["jobs"]);
  await mkdir(outputsDir, { recursive: true });
  await mkdir(jobsDir, { recursive: true });

  const finalPath = resolveSafeStoragePath(["outputs", filename]);
  const cacheMetaPath = resolveSafeStoragePath(["jobs", `tts-${cacheKey}.json`]);

  if (await fileExists(finalPath)) {
    const durationSec = await probeDurationSec(finalPath);
    return {
      url: `/api/media/outputs/${filename}`,
      cached: true,
      provider,
      model,
      voice,
      phoneticRulesLoaded: mandates.length,
      phoneticSource: phonetics.source,
      durationSec,
    };
  }

  let audioBuffer: Buffer;
  if (provider === "elevenlabs") {
    const elKey = process.env.ELEVENLABS_API_KEY?.trim();
    if (!elKey) {
      throw new Error("Missing ELEVENLABS_API_KEY for ElevenLabs TTS.");
    }
    const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=pcm_24000`;
    const resp = await fetchWithRetry(
      url,
      {
        method: "POST",
        headers: {
          "xi-api-key": elKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          model_id: model,
        }),
      },
      "ElevenLabs TTS",
    );
    audioBuffer = Buffer.from(await resp.arrayBuffer());
  } else {
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const url = `${baseUrl.replace(/\/$/, "")}/chat/completions`;
    const resp = await fetchWithRetry(
      url,
      {
        method: "POST",
        headers: {
          Authorization: toAuthorizationHeader(apiKey),
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Urlaach Studio TTS",
        },
        body: JSON.stringify({
          model,
          stream: true,
          modalities: ["text", "audio"],
          audio: {
            voice,
            format: "pcm16",
          },
          messages: [
            {
              role: "system",
              content:
                `${instructions}\n\nSpeak ONLY the exact Mongolian dialogue provided by the user. Do not add introductions, explanations, or commentary.`,
            },
            {
              role: "user",
              content: text,
            },
          ],
        }),
      },
      "OpenRouter TTS",
    );

    const sseText = await resp.text();
    const audioChunks: Buffer[] = [];
    for (const rawLine of sseText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const parsed = JSON.parse(payload) as {
          error?: { message?: string };
          choices?: Array<{
            delta?: { audio?: { data?: string } };
            message?: { audio?: { data?: string } };
          }>;
        };
        if (parsed.error?.message) {
          throw new Error(`OpenRouter TTS stream error: ${parsed.error.message}`);
        }
        const b64 =
          parsed.choices?.[0]?.delta?.audio?.data ??
          parsed.choices?.[0]?.message?.audio?.data;
        if (typeof b64 === "string" && b64.length > 0) {
          audioChunks.push(Buffer.from(b64, "base64"));
        }
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("OpenRouter TTS stream error")) {
          throw e;
        }
      }
    }
    audioBuffer = Buffer.concat(audioChunks);
  }

  if (audioBuffer.byteLength <= 100) {
    throw new Error("TTS provider returned empty or truncated audio.");
  }

  await renderCleanStereoWav(audioBuffer, finalPath);

  // Store provenance strictly under internal jobs/ (never inside public outputs/)
  const tmpMeta = `${cacheMetaPath}.${randomUUID().slice(0, 6)}.tmp`;
  try {
    await writeFile(
      tmpMeta,
      JSON.stringify(
        {
          key: cacheKey,
          provider,
          model,
          voice,
          voiceActorId: actor.id,
          actingStateId: acting.id,
          phoneticSource: phonetics.source,
          phoneticMandateCount: mandates.length,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      "utf8",
    );
    await rename(tmpMeta, cacheMetaPath);
  } finally {
    await unlink(tmpMeta).catch(() => {});
  }

  const durationSec = await probeDurationSec(finalPath);
  return {
    url: `/api/media/outputs/${filename}`,
    cached: false,
    provider,
    model,
    voice,
    phoneticRulesLoaded: mandates.length,
    phoneticSource: phonetics.source,
    durationSec,
  };
}
