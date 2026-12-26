import { NextResponse } from "next/server";

import { getTTSCapabilities, synthesizeSpeech, type TTSProviderId } from "@/audio/tts-engine";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";
import {
  MissingCredentialsError,
  formatMissingCredentialsMessage,
  formatOpenRouterAuthError,
} from "@/generation/credentials";

/** Reports available TTS engines, voice repertory, and Duut Lab phonetic dictionary status. */
export async function GET(): Promise<NextResponse> {
  try {
    const capabilities = await getTTSCapabilities();
    return NextResponse.json({
      ...capabilities,
      actors: VOICE_CAST.map((v) => ({
        id: v.id,
        labelMn: v.labelMn,
        labelEn: v.labelEn,
        gender: v.gender,
        defaultWps: v.defaultWps,
        baseVoice: v.baseVoice,
      })),
      actingStates: ACTING_STATES.map((a) => ({
        id: a.id,
        labelMn: a.labelMn,
        labelEn: a.labelEn,
      })),
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to inspect TTS status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Synthesizes a single Mongolian dialogue cue into a clean 48 kHz stereo WAV with SHA-256 caching. */
export async function POST(request: Request): Promise<NextResponse> {
  let locale: "mn" | "en" = "mn";
  try {
    const body = (await request.json()) as {
      text?: unknown;
      voiceActorId?: unknown;
      actingStateId?: unknown;
      provider?: unknown;
      model?: unknown;
      locale?: unknown;
    };
    locale = body.locale === "en" ? "en" : "mn";

    if (typeof body.text !== "string" || !body.text.trim()) {
      return NextResponse.json(
        { error: locale === "en" ? "Missing dialogue text." : "Дуу хоолой болгох текст хоосон байна." },
        { status: 400 },
      );
    }

    const provider: TTSProviderId =
      body.provider === "elevenlabs" ? "elevenlabs" : "openrouter";

    const result = await synthesizeSpeech({
      text: body.text,
      voiceActorId: typeof body.voiceActorId === "string" ? body.voiceActorId : undefined,
      actingStateId: typeof body.actingStateId === "string" ? body.actingStateId : undefined,
      provider,
      model: typeof body.model === "string" ? body.model : undefined,
    });

    return NextResponse.json(result);
  } catch (caught) {
    if (caught instanceof MissingCredentialsError) {
      return NextResponse.json(
        { error: formatMissingCredentialsMessage(locale) },
        { status: 401 },
      );
    }
    const rawMessage = caught instanceof Error ? caught.message : "";
    if (/\(401\)|\b401\b/.test(rawMessage)) {
      return NextResponse.json(
        { error: formatOpenRouterAuthError(401, locale) },
        { status: 401 },
      );
    }
    if (/\(403\)|\b403\b/.test(rawMessage)) {
      return NextResponse.json(
        { error: formatOpenRouterAuthError(403, locale) },
        { status: 403 },
      );
    }
    if (/\(402\)|\b402\b/.test(rawMessage)) {
      return NextResponse.json(
        { error: formatOpenRouterAuthError(402, locale) },
        { status: 402 },
      );
    }
    const fallback =
      locale === "en"
        ? "Voice synthesis failed. Please try again."
        : "Дуу хоолой үүсгэхэд алдаа гарлаа. Дахин оролдоно уу.";
    return NextResponse.json({ error: rawMessage || fallback }, { status: 500 });
  }
}
