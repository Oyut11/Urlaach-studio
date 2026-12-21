import { scanFileInBrowser } from "./browser-scan";

export type UploadScanPhase =
  | { state: "scanning"; fileName: string; sizeBytes: number }
  | { state: "clean"; fileName: string; sizeBytes: number; sha256: string | null }
  | { state: "blocked"; fileName: string; reason: string; reasonMn: string };

type HashScanResult = {
  configured: boolean;
  status: string;
  malicious?: number;
  suspicious?: number;
};

async function checkOptionalHashReputation(sha256: string): Promise<HashScanResult | null> {
  try {
    const res = await fetch("/api/scan-hash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha256 }),
    });
    if (!res.ok) return null;
    return (await res.json()) as HashScanResult;
  } catch {
    return null;
  }
}

export async function uploadMedia(
  file: File,
  options?: { onScanStatus?: (phase: UploadScanPhase) => void },
): Promise<{
  url: string;
  sha256: string | null;
  category: "media" | "document";
  extractedText?: string;
}> {
  options?.onScanStatus?.({
    state: "scanning",
    fileName: file.name,
    sizeBytes: file.size,
  });

  const report = await scanFileInBrowser(file);
  if (!report.result.ok) {
    options?.onScanStatus?.({
      state: "blocked",
      fileName: file.name,
      reason: report.result.reason,
      reasonMn: report.result.reasonMn,
    });
    throw new Error(report.result.reasonMn || report.result.reason);
  }

  // Optional SHA-256 reputation check (only sends hash, never file bytes; gracefully skipped if unconfigured)
  if (report.sha256) {
    const rep = await checkOptionalHashReputation(report.sha256);
    if (rep?.configured && (rep.status === "malicious" || rep.status === "suspicious")) {
      const hits = (rep.malicious ?? 0) + (rep.suspicious ?? 0);
      const reason = `VirusTotal flagged this file hash (${hits} engine detections).`;
      const reasonMn = `Энэ файлын SHA-256 код аюултай гэж бүртгэгдсэн тул хориглолоо (${hits} илрүүлэлт).`;
      options?.onScanStatus?.({
        state: "blocked",
        fileName: file.name,
        reason,
        reasonMn,
      });
      throw new Error(reasonMn);
    }
  }

  options?.onScanStatus?.({
    state: "clean",
    fileName: file.name,
    sizeBytes: file.size,
    sha256: report.sha256,
  });

  const form = new FormData();
  form.append("file", file, file.name);

  const res = await fetch("/api/upload", {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error || `Upload failed (${res.status})`);
  }

  const data = (await res.json()) as { url?: unknown; extractedText?: unknown };
  if (typeof data.url !== "string" || !data.url) {
    throw new Error("Upload response missing media URL");
  }
  return {
    url: data.url,
    sha256: report.sha256,
    category: report.result.category,
    ...(typeof data.extractedText === "string" && data.extractedText
      ? { extractedText: data.extractedText }
      : {}),
  };
}
