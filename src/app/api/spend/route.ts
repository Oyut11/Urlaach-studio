import { NextResponse } from "next/server";

import { getSpendSummary } from "@/generation/spend";

/** Returns today's estimated OpenRouter spend, the configured daily cap, and recent ledger events. */
export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json(await getSpendSummary());
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "Failed to read spend ledger";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
