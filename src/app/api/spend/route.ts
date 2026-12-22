import { NextResponse } from "next/server";

import { getSpendSummary, setDailySpendCapUsd } from "@/generation/spend";

/** Returns today's estimated OpenRouter spend, the active daily cap, and recent ledger events. */
export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json(await getSpendSummary());
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to read spend ledger";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** Updates the user's daily spend cap (`null` or `0` disables the limit). */
export async function PUT(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Expected an object with capUsd" }, { status: 400 });
  }

  const rawCap = (body as { capUsd?: unknown }).capUsd;
  if (rawCap !== null && (typeof rawCap !== "number" || !Number.isFinite(rawCap) || rawCap < 0)) {
    return NextResponse.json(
      { error: "Daily spend limit must be 0, null, or a positive USD amount." },
      { status: 400 },
    );
  }

  try {
    await setDailySpendCapUsd(rawCap);
    return NextResponse.json(await getSpendSummary());
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to save spend limit";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
