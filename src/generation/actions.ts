"use server";

import { cookies } from "next/headers";

import { getModel, parseSettings } from "./catalog";
import type { GenerationPlane } from "./catalog/types";
import {
  PLATFORM_KEY_COOKIE,
  PLATFORM_KEY_COOKIE_OPTIONS,
  encodeCredentials,
  parseCredentialInput,
  verifyOpenRouterKey,
} from "./credentials";
import { createPlatformClient } from "./platform";
import type { StatusResult } from "./platform";
import { assertSpendAllowed, recordSpend } from "./spend";
import { resolveActiveApiKey, resolveOpenRouterAuth } from "./server-auth";
import { toOpenRouterRequest } from "./to-platform";

export type CredentialActionResult = { ok: true } | { ok: false; error: string };

export async function savePlatformCredentials(data: unknown): Promise<CredentialActionResult> {
  try {
    const { apiKey, locale } = parseCredentialInput(data);
    const verifiedKey = await verifyOpenRouterKey(apiKey, {
      baseUrl: process.env.OPENROUTER_API_BASE_URL?.trim() || "https://openrouter.ai/api/v1",
      locale,
    });
    const jar = await cookies();
    jar.set(PLATFORM_KEY_COOKIE, encodeCredentials(verifiedKey), PLATFORM_KEY_COOKIE_OPTIONS);
    return { ok: true };
  } catch (caught) {
    const isEn =
      data !== null &&
      typeof data === "object" &&
      !Array.isArray(data) &&
      (data as { locale?: unknown }).locale === "en";
    const fallback = isEn
      ? "Could not save the OpenRouter API key."
      : "OpenRouter API түлхүүр хадгалж чадсангүй.";
    return {
      ok: false,
      error: caught instanceof Error && caught.message ? caught.message : fallback,
    };
  }
}

export async function clearPlatformCredentials() {
  const jar = await cookies();
  jar.set(PLATFORM_KEY_COOKIE, "", { ...PLATFORM_KEY_COOKIE_OPTIONS, maxAge: 0 });
}

export async function hasPlatformCredentials() {
  return (await resolveActiveApiKey()) !== null;
}

export async function submitGeneration(plane: GenerationPlane) {
  const model = getModel(plane.model);
  const parsed: GenerationPlane = {
    ...plane,
    settings: parseSettings(model, plane.settings),
  };
  // estUsd is a catalog-rate estimate, not billed actuals — upstream invoices
  // are only approximated, so the ledger records estimates by design.
  const estUsd = await assertSpendAllowed(model.id, parsed.settings);
  const request = await toOpenRouterRequest(parsed);
  const client = createPlatformClient(await resolveOpenRouterAuth());
  const queued =
    request.surface === "image"
      ? await client.submitImage(request.body)
      : await client.submitVideo(request.body);
  await recordSpend({
    modelId: model.id,
    surface: request.surface,
    estUsd,
    requestId: queued.requestId,
  });
  return queued;
}

export async function getGenerationStatuses(data: unknown): Promise<StatusResult[]> {
  const requestIds = parseRequestIds(data);
  const client = createPlatformClient(await resolveOpenRouterAuth());
  return Promise.all(
    requestIds.map(async (requestId): Promise<StatusResult> => {
      try {
        return { requestId, status: await client.status(requestId) };
      } catch (caught) {
        return { requestId, error: caught instanceof Error ? caught.message : String(caught) };
      }
    }),
  );
}

function parseRequestIds(data: unknown): string[] {
  const payload = asObject(data, "Invalid status payload");
  const requestIds = payload.requestIds;
  if (!Array.isArray(requestIds) || requestIds.length === 0) {
    throw new Error("Invalid request ids");
  }
  return requestIds.map((requestId) => {
    if (typeof requestId !== "string" || !requestId) throw new Error("Invalid request id");
    return requestId;
  });
}

function asObject(data: unknown, message: string): Record<string, unknown> {
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error(message);
  return data as Record<string, unknown>;
}
