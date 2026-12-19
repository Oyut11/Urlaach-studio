import { NextResponse } from "next/server";

import { toAuthorizationHeader } from "@/generation/credentials";
import { resolveOpenRouterAuth } from "@/generation/server-auth";

type ChatMsg = { role: "user" | "assistant"; content: string };

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { apiKey, baseUrl } = await resolveOpenRouterAuth();
    const body = (await request.json()) as {
      messages?: ChatMsg[];
      locale?: "mn" | "en";
      projectContext?: string;
    };

    const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    if (messages.length === 0) {
      return NextResponse.json({ error: "Empty chat messages" }, { status: 400 });
    }

    const llmModel = process.env.OPENROUTER_LLM_MODEL?.trim() || "google/gemini-2.5-flash";
    const isEn = body.locale === "en";

    const systemPrompt = isEn
      ? `You are the Creative Director assistant inside Urlaach Studio. Help craft concise, high-impact visual prompts for image/video generation, hooks, and commercial scripts. When suggesting a generation prompt, make it vivid, cinematic, and ready to paste into the Cinema Composer. Project context: ${body.projectContext || "General studio project"}.`
      : `Та бол Урлаач Студийн Бүтээлч Найруулагч туслах. Монгол хэрэглэгчдэд зориулж байгалийн, цэгцтэй, амьд монгол хэлээр (хиймэл -лт болон албаны идэвхгүй хэвээс зайлсхийж) зохиол, сурталчилгааны текст, хадмал орчуулга болон зураг/видео үүсгэх промпт боловсруулахад тусална уу. Хэрэв зураг эсвэл видео үүсгэх промпт санал болговол OpenRouter-ийн видео загваруудад шууд оруулахад бэлэн тодорхой дүрслэлтэйгээр бичиж өгнө үү. Төслийн мэдээлэл: ${body.projectContext || "Ерөнхий төсөл"}.`;

    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: toAuthorizationHeader(apiKey),
        "Content-Type": "application/json",
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Urlaach Studio Chat",
      },
      body: JSON.stringify({
        model: llmModel,
        temperature: 0.7,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: `OpenRouter Chat error (${res.status}): ${errText.slice(0, 300)}` },
        { status: res.status },
      );
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = payload.choices?.[0]?.message?.content?.trim() || "";
    return NextResponse.json({ reply, model: llmModel });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Chat request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
