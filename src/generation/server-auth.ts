import { readFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";

import {
  MissingCredentialsError,
  PLATFORM_KEY_COOKIE,
  decodeCredentials,
  validateOpenRouterKey,
} from "@/generation/credentials";

async function resolveServerOpenRouterKey(): Promise<string | null> {
  const envKey = process.env.OPENROUTER_API_KEY?.trim();
  if (envKey) {
    try {
      return validateOpenRouterKey(envKey);
    } catch {
      return null;
    }
  }

  const studioDir = process.env.OPENROUTER_STUDIO_DATA_DIR?.trim();
  if (!studioDir) return null;

  try {
    const raw = await readFile(path.join(studioDir, "credentials.json"), "utf8");
    const parsed = JSON.parse(raw) as { api_key?: string; api_key_file?: string };
    if (typeof parsed.api_key === "string" && parsed.api_key.trim()) {
      return validateOpenRouterKey(parsed.api_key);
    }
    if (typeof parsed.api_key_file === "string" && parsed.api_key_file.trim()) {
      const fileKey = (await readFile(parsed.api_key_file.trim(), "utf8")).trim();
      if (fileKey) return validateOpenRouterKey(fileKey);
    }
  } catch {
    return null;
  }

  return null;
}

/** Resolves the active OpenRouter API key from cookie -> env -> optional credentials.json. */
export async function resolveActiveApiKey(): Promise<string | null> {
  const jar = await cookies();
  const fromCookie = decodeCredentials(jar.get(PLATFORM_KEY_COOKIE)?.value)?.apiKey;
  if (fromCookie) return fromCookie;
  return resolveServerOpenRouterKey();
}

/** Shared server-side OpenRouter key + base URL resolver for Server Actions and API routes. */
export async function resolveOpenRouterAuth(): Promise<{ apiKey: string; baseUrl: string }> {
  const apiKey = await resolveActiveApiKey();
  if (!apiKey) throw new MissingCredentialsError();
  const baseUrl = process.env.OPENROUTER_API_BASE_URL?.trim() || "https://openrouter.ai/api/v1";
  return { apiKey, baseUrl };
}
