export const PLATFORM_KEY_COOKIE = "urlaach_openrouter_key";

export const PLATFORM_KEY_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

export class MissingCredentialsError extends Error {
  constructor() {
    super("Missing OpenRouter API key");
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

export function parseCredentialInput(data: unknown): { apiKey: string } {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Enter an OpenRouter API key");
  }
  const record = data as { apiKey?: unknown; api_key?: unknown };
  const apiKey = record.apiKey ?? record.api_key;
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error("Enter an OpenRouter API key");
  }
  return { apiKey: validateOpenRouterKey(apiKey) };
}

export function toAuthorizationHeader(apiKey: string): string {
  return `Bearer ${validateOpenRouterKey(apiKey)}`;
}

export function validateOpenRouterKey(raw: string): string {
  const key = raw.trim();
  if (key.length < 16 || key.length > 4096 || /\s/.test(key)) {
    throw new Error("OpenRouter API key must be a valid token (e.g. sk-or-v1-...)");
  }
  return key;
}
