import { NextResponse } from "next/server";

import { getTTSCapabilities, synthesizeSpeech, type TTSProviderId } from "@/audio/tts-engine";
import { ACTING_STATES, VOICE_CAST } from "@/audio/voice-cast";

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
  try {
    const body = (await request.json()) as {
      text?: unknown;
      voiceActorId?: unknown;
      actingStateId?: unknown;
      provider?: unknown;
      model?: unknown;
    };

    if (typeof body.text !== "string" || !body.text.trim()) {
      return NextResponse.json({ error: "Missing dialogue text." }, { status: 400 });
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
    const message = caught instanceof Error ? caught.message : "Voice synthesis failed";
    const status = message.toLowerCase().includes("missing") ? 401 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
