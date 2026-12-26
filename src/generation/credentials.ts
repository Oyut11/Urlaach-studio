export type AuthLocale = "mn" | "en";

export const PLATFORM_KEY_COOKIE = "urlaach_openrouter_key";

export const PLATFORM_KEY_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

const OPENROUTER_KEY_PREFIX = "sk-or-v1-";
const DEFAULT_VERIFY_TIMEOUT_MS = 10_000;

export function formatMissingCredentialsMessage(locale: AuthLocale = "mn"): string {
  return locale === "en"
    ? 'OpenRouter API key is not configured. Click "OpenRouter" in the bottom-left sidebar and enter your "sk-or-v1-" key.'
    : 'OpenRouter API түлхүүр тохируулаагүй байна. Зүүн доод хэсгийн "OpenRouter" товч дээр дарж "sk-or-v1-" түлхүүрээ оруулна уу.';
}

export function formatInvalidKeyFormatMessage(locale: AuthLocale = "mn"): string {
  return locale === "en"
    ? 'Invalid OpenRouter API key format. Please enter a valid key starting with "sk-or-v1-" with no spaces or quotes.'
    : 'OpenRouter API түлхүүрийн бүтэц буруу байна. "sk-or-v1-" гэж эхэлсэн, хоосон зай болон хашилтгүй хүчинтэй түлхүүр оруулна уу.';
}

export function resolveAuthLocale(data: unknown): AuthLocale {
  if (
    data !== null &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    (data as { locale?: unknown }).locale === "en"
  ) {
    return "en";
  }
  return "mn";
}

export function formatOpenRouterAuthError(status: number, locale: AuthLocale = "mn"): string {
  if (status === 401 || status === 403) {
    return locale === "en"
      ? 'Your OpenRouter API key is invalid or expired. Click "OpenRouter" in the bottom-left sidebar and enter a valid "sk-or-v1-" key from openrouter.ai/settings/keys.'
      : 'OpenRouter API түлхүүр буруу эсвэл хүчингүй болсон байна. Зүүн доод хэсгийн "OpenRouter" товч дээр дарж openrouter.ai/settings/keys хуудаснаас авсан хүчинтэй "sk-or-v1-" түлхүүрээ шинээр оруулна уу.';
  }
  if (status === 402) {
    return locale === "en"
      ? "Your OpenRouter credit balance is insufficient. Please add credits at openrouter.ai/settings/credits and try again."
      : "OpenRouter дансны үлдэгдэл хүрэлцэхгүй байна. openrouter.ai/settings/credits хуудсаар орж дансаа цэнэглээд дахин оролдоно уу.";
  }
  return locale === "en"
    ? `OpenRouter request failed (${status}). Please try again.`
    : `OpenRouter хүсэлт амжилтгүй боллоо (код ${status}). Дахин оролдоно уу.`;
}

export class MissingCredentialsError extends Error {
  constructor(locale: AuthLocale = "mn") {
    super(formatMissingCredentialsMessage(locale));
    this.name = "MissingCredentialsError";
  }
}

export function encodeCredentials(apiKey: string): string {
  return JSON.stringify({ apiKey: validateOpenRouterKey(apiKey) });
}

export function decodeCredentials(raw: string | undefined): { apiKey: string } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const apiKey = (parsed as { apiKey?: unknown }).apiKey;
    if (typeof apiKey !== "string" || !apiKey.trim()) return null;
    return { apiKey: validateOpenRouterKey(apiKey) };
  } catch {
    return null;
  }
}

export function parseCredentialInput(data: unknown): { apiKey: string; locale: AuthLocale } {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(
      'OpenRouter API түлхүүрээ оруулна уу.',
    );
  }
  const record = data as { apiKey?: unknown; api_key?: unknown; locale?: unknown };
  const locale: AuthLocale = record.locale === "en" ? "en" : "mn";
  const apiKey = record.apiKey ?? record.api_key;
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error(
      locale === "en"
        ? "Please enter your OpenRouter API key."
        : "OpenRouter API түлхүүрээ оруулна уу.",
    );
  }
  return { apiKey: validateOpenRouterKey(apiKey, locale), locale };
}

export function toAuthorizationHeader(apiKey: string): string {
  return `Bearer ${validateOpenRouterKey(apiKey)}`;
}

export function validateOpenRouterKey(raw: string, locale: AuthLocale = "mn"): string {
  const key = raw.trim();
  if (
    !key.startsWith(OPENROUTER_KEY_PREFIX) ||
    key.length < 16 ||
    key.length > 4096 ||
    /\s/.test(key) ||
    /["'`<>]/.test(key)
  ) {
    throw new Error(formatInvalidKeyFormatMessage(locale));
  }
  return key;
}

export async function verifyOpenRouterKey(
  rawKey: string,
  options?: {
    baseUrl?: string;
    locale?: AuthLocale;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<string> {
  const locale: AuthLocale = options?.locale === "en" ? "en" : "mn";
  const key = validateOpenRouterKey(rawKey, locale);
  const baseUrl = (options?.baseUrl?.trim() || "https://openrouter.ai/api/v1").replace(/\/$/, "");
  const fetchFn = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_VERIFY_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetchFn(`${baseUrl}/key`, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
      },
    });
  } catch {
    throw new Error(
      locale === "en"
        ? "Could not reach OpenRouter to verify this key. Please check your internet connection and try again."
        : "OpenRouter сервертэй холбогдож түлхүүр шалгаж чадсангүй. Интернэт холболтоо шалгаад дахин оролдоно уу.",
    );
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      locale === "en"
        ? 'This OpenRouter API key is invalid or revoked. Please create a fresh "sk-or-v1-" key at openrouter.ai/settings/keys and paste the full key.'
        : 'Энэ OpenRouter API түлхүүр хүчингүй эсвэл хугацаа нь дууссан байна. openrouter.ai/settings/keys хуудаснаас шинэ "sk-or-v1-" түлхүүр үүсгэж бүтнээр нь хуулж оруулна уу.',
    );
  }

  if (!res.ok) {
    throw new Error(
      locale === "en"
        ? `OpenRouter key verification returned a temporary error (${res.status}). Please wait a moment and try again.`
        : `OpenRouter түлхүүр шалгах үйлчилгээ түр алдаа заалаа (код ${res.status}). Хэдэн хором хүлээгээд дахин оролдоно уу.`,
    );
  }

  return key;
}
