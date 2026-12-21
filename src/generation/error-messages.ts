/**
 * Maps raw upstream AI provider errors (OpenRouter / ElevenLabs / network)
 * into concise, actionable Mongolian or English user-facing messages while
 * preserving the key status code when helpful for troubleshooting.
 */

export type ProviderErrorKind =
  | "credits"
  | "rate_limit"
  | "timeout"
  | "nsfw"
  | "network"
  | "generic";

export function classifyProviderError(raw: unknown): ProviderErrorKind {
  const text = typeof raw === "string" ? raw : "";
  const lower = text.toLowerCase();
  if (
    /\b402\b/.test(lower) ||
    /insufficient\s*credits?|out\s*of\s*credits?|payment\s*required|not\s*enough\s*credits?|quota_exceeded|credit\s*balance/i.test(
      text,
    )
  ) {
    return "credits";
  }
  if (/\b429\b/.test(lower) || /rate\s*limit|too\s*many\s*requests|quota/i.test(text)) {
    return "rate_limit";
  }
  if (/nsfw|content[\s_-]*policy|safety\s*filter|flagged/i.test(text)) {
    return "nsfw";
  }
  if (/\b504\b/.test(lower) || /timed?\s*out|timeout/i.test(text)) {
    return "timeout";
  }
  if (/failed\s*to\s*fetch|networkerror|econnreset|enotfound|offline/i.test(text)) {
    return "network";
  }
  return "generic";
}

export function formatProviderError(raw: unknown, locale: "mn" | "en" = "mn"): string {
  const clean = typeof raw === "string" ? raw.trim() : "";
  if (!clean) {
    return locale === "mn"
      ? "Тодорхойгүй алдаа гарлаа. Дахин оролдоно уу."
      : "An unknown error occurred. Please try again.";
  }

  const kind = classifyProviderError(clean);
  if (kind === "credits") {
    return locale === "mn"
      ? "Үлдэгдэл хүрэлцэхгүй байна (402). OpenRouter эсвэл ElevenLabs дансаа цэнэглэх, эсвэл арай хямд загвар сонгоод дахин оролдоно уу."
      : "Insufficient provider credits (402). Please top up your OpenRouter or ElevenLabs balance, or switch to a lower-cost model and try again.";
  }
  if (kind === "rate_limit") {
    return locale === "mn"
      ? "Хүсэлтийн хязгаар түр хэтэрлээ (429). Хэдэн секунд хүлээгээд дахин оролдох, эсвэл өөр загвар сонгоно уу."
      : "Provider rate limit or quota reached (429). Please wait a few seconds and retry, or switch to another model.";
  }
  if (kind === "nsfw") {
    return locale === "mn"
      ? "Үр дүн нь загвар нийлүүлэгчийн аюулгүй байдлын шүүлтүүрт өртлөө. Тайлбараа өөрчлөөд дахин оролдоно уу."
      : "The provider's safety filter blocked this result. Please adjust your prompt and try again.";
  }
  if (kind === "timeout") {
    return locale === "mn"
      ? "Хүсэлтийн хугацаа дууслаа (timeout). Түр хүлээгээд дахин оролдоно уу."
      : "The request timed out. Please wait a moment and try again.";
  }
  if (kind === "network") {
    return locale === "mn"
      ? "Сүлжээний холболт тасарлаа. Интернэтээ шалгаад дахин оролдоно уу."
      : "Network connection interrupted. Please check your internet connection and try again.";
  }
  return clean;
}
