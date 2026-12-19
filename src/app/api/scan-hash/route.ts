import { NextResponse } from "next/server";

const SHA256_RE = /^[a-f0-9]{64}$/i;

export type HashScanResponse = {
  configured: boolean;
  status: "skipped" | "clean" | "malicious" | "suspicious" | "unknown" | "rate_limited" | "error";
  malicious?: number;
  suspicious?: number;
  harmless?: number;
  undetected?: number;
};

/**
 * Optional SHA-256 reputation lookup via VirusTotal v3.
 * Privacy-preserving: receives ONLY the 64-hex SHA-256 hash (never file bytes).
 * Degrades cleanly to `{ configured: false, status: "skipped" }` when VIRUSTOTAL_API_KEY is unset.
 */
export async function POST(request: Request): Promise<NextResponse<HashScanResponse | { error: string }>> {
  let body: { sha256?: unknown };
  try {
    body = (await request.json()) as { sha256?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawHash = typeof body.sha256 === "string" ? body.sha256.trim().toLowerCase() : "";
  if (!SHA256_RE.test(rawHash)) {
    return NextResponse.json({ error: "Invalid SHA-256 hash." }, { status: 400 });
  }

  const apiKey = process.env.VIRUSTOTAL_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ configured: false, status: "skipped" });
  }

  try {
    const res = await fetch(`https://www.virustotal.com/api/v3/files/${rawHash}`, {
      method: "GET",
      headers: {
        "x-apikey": apiKey,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (res.status === 404) {
      return NextResponse.json({ configured: true, status: "unknown" });
    }
    if (res.status === 429) {
      return NextResponse.json({ configured: true, status: "rate_limited" });
    }
    if (!res.ok) {
      return NextResponse.json({ configured: true, status: "error" });
    }

    const payload = (await res.json()) as {
      data?: {
        attributes?: {
          last_analysis_stats?: {
            malicious?: number;
            suspicious?: number;
            harmless?: number;
            undetected?: number;
          };
        };
      };
    };

    const stats = payload.data?.attributes?.last_analysis_stats;
    const malicious = Number(stats?.malicious ?? 0);
    const suspicious = Number(stats?.suspicious ?? 0);
    const harmless = Number(stats?.harmless ?? 0);
    const undetected = Number(stats?.undetected ?? 0);

    const status: HashScanResponse["status"] =
      malicious > 0 ? "malicious" : suspicious >= 2 ? "suspicious" : "clean";

    return NextResponse.json({
      configured: true,
      status,
      malicious,
      suspicious,
      harmless,
      undetected,
    });
  } catch {
    return NextResponse.json({ configured: true, status: "error" });
  }
}
