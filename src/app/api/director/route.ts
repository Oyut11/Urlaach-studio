import { NextResponse } from "next/server";

import { toAuthorizationHeader } from "@/generation/credentials";
import { resolveOpenRouterAuth } from "@/generation/server-auth";

type DirectorShot = {
  title: string;
  duration: number;
  prompt: string;
  subtitle: string;
  modelId: string;
};

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const body = (await request.json()) as {
      projectName?: string;
      format?: string;
      targetDuration?: number;
      aspectRatio?: string;
      concept?: string;
      script?: string;
      elements?: Array<{ name: string; handle: string; description: string }>;
      locale?: "mn" | "en";
    };

    const targetDuration = Math.max(4, Math.min(180, Number(body.targetDuration) || 8));
    const llmModel = process.env.OPENROUTER_LLM_MODEL?.trim() || "google/gemini-2.5-flash";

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
      "subtitle": "Fluent, natural Mongolian subtitle line for this shot (avoid stiff -лт nominalizations and mechanical passives; use standard double quotes if quoting).",
      "modelId": "veo-3.1-lite" | "veo-3.1-fast" | "wan-3" | "seedance-2.5"
    }
  ]
}
Keep total shot durations close to ${targetDuration}s. Each shot should be 4-8 seconds and focus on ONE clear visual beat.`;

    const userMessage = [
      `Project: ${body.projectName || "Urlaach Project"}`,
      `Format: ${body.format || "commercial_ad"}`,
      `Aspect Ratio: ${body.aspectRatio || "9:16"}`,
      `Target Total Duration: ${targetDuration}s`,
      `Locale: ${body.locale || "mn"}`,
      `Concept: ${body.concept || ""}`,
      `Script / Voiceover:\n${body.script || ""}`,
      `Saved @Elements:\n${elementsBlock}`,
    ].join("\n\n");

    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: toAuthorizationHeader(apiKey),
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Urlaach Studio AI Director",
      },
      body: JSON.stringify({
        model: llmModel,
        temperature: 0.5,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `OpenRouter Director error (${res.status}): ${errText.slice(0, 300)}` },
        { status: res.status },
      );
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = payload.choices?.[0]?.message?.content ?? "{}";
    const cleaned = rawContent.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    const parsed = JSON.parse(cleaned) as { shots?: DirectorShot[] };
    const shots = Array.isArray(parsed.shots) ? parsed.shots : [];

    return NextResponse.json({ shots, model: llmModel });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Director failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
