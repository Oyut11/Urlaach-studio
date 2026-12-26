import { randomUUID } from "node:crypto";

import { formatOpenRouterAuthError, toAuthorizationHeader } from "./credentials";
import { readJobCache, saveOutputBytes, writeJobCache } from "./storage";

export class PlatformError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(messageFromBody(status, body));
    this.name = "PlatformError";
    this.status = status;
    this.body = body;
  }
}

export type QueuedGeneration = {
  status: string;
  requestId: string;
  statusUrl: string;
  cancelUrl: string;
};

export type GenerationStatus = {
  status: string;
  requestId: string;
  images?: Array<{ url: string }>;
  video?: { url: string };
  error?: unknown;
};

export type StatusResult =
  | { requestId: string; status: GenerationStatus }
  | { requestId: string; error: string };

export type PlatformClientOptions = {
  apiKey: string;
  baseUrl: string;
  fetch?: typeof fetch;
};

export function createPlatformClient(options: PlatformClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/$/, "");
  const fetchImpl = options.fetch ?? fetch;
  const auth = toAuthorizationHeader(options.apiKey);

  function headers(withJson: boolean): Record<string, string> {
    return {
      Authorization: auth,
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "Urlaach Studio",
      ...(withJson ? { "Content-Type": "application/json" } : {}),
    };
  }

  async function sendJson(method: "GET" | "POST", apiPath: string, body?: Record<string, unknown>) {
    const url = `${baseUrl}${apiPath}`;
    const response = await fetchImpl(url, {
      method,
      headers: headers(Boolean(body)),
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await readJson(response);
    if (!response.ok) throw new PlatformError(response.status, payload);
    return payload;
  }

  return {
    /** Submits an OpenRouter image generation job (`POST /images`) and caches local PNG output. */
    async submitImage(body: Record<string, unknown>): Promise<QueuedGeneration> {
      const payload = asRecord(await sendJson("POST", "/images", body));
      const dataList = Array.isArray(payload.data) ? payload.data : [];
      if (dataList.length === 0) {
        throw new PlatformError(502, { detail: "OpenRouter image response contained no images" });
      }

      const requestId = `img-${randomUUID().slice(0, 14)}`;
      const images: Array<{ url: string }> = [];

      for (let i = 0; i < dataList.length; i++) {
        const item = asRecord(dataList[i]);
        let bytes: Uint8Array | null = null;
        let ext = ".png";

        if (typeof item.b64_json === "string" && item.b64_json) {
          bytes = new Uint8Array(Buffer.from(item.b64_json, "base64"));
          if (bytes[0] === 0xff && bytes[1] === 0xd8) ext = ".jpg";
          else if (bytes[0] === 0x52 && bytes[1] === 0x49) ext = ".webp";
        } else if (typeof item.url === "string" && item.url) {
          const dl = await fetchImpl(item.url);
          if (!dl.ok) throw new PlatformError(dl.status, { detail: "Failed to download generated image" });
          const ctype = (dl.headers.get("content-type") || "").toLowerCase();
          if (ctype.includes("jpeg") || ctype.includes("jpg")) ext = ".jpg";
          else if (ctype.includes("webp")) ext = ".webp";
          bytes = new Uint8Array(await dl.arrayBuffer());
        }

        if (bytes) {
          const saved = await saveOutputBytes(requestId, bytes, ext, i);
          images.push({ url: saved.url });
        }
      }

      if (images.length === 0) {
        throw new PlatformError(502, { detail: "OpenRouter returned no downloadable image bytes" });
      }

      const doneStatus: GenerationStatus = {
        status: "completed",
        requestId,
        images,
      };
      await writeJobCache(requestId, doneStatus);

      return {
        status: "completed",
        requestId,
        statusUrl: "",
        cancelUrl: "",
      };
    },

    /** Submits an asynchronous OpenRouter video generation job (`POST /videos`). */
    async submitVideo(body: Record<string, unknown>): Promise<QueuedGeneration> {
      const payload = asRecord(await sendJson("POST", "/videos", body));
      const requestId = stringField(payload, "id") ?? stringField(payload, "job_id");
      if (!requestId) {
        throw new PlatformError(502, { detail: "OpenRouter video response missing job id" });
      }
      return {
        status: normalizeStatus(stringField(payload, "status") ?? "queued"),
        requestId,
        statusUrl: stringField(payload, "polling_url") ?? "",
        cancelUrl: "",
      };
    },

    /** Checks local cache first, then polls OpenRouter `/videos/{id}` and downloads completed MP4 locally. */
    async status(requestId: string): Promise<GenerationStatus> {
      if (!requestId) throw new PlatformError(400, { detail: "Missing request id" });

      const cached = await readJobCache<GenerationStatus>(requestId);
      if (cached && (cached.status === "completed" || cached.status === "failed" || cached.status === "canceled")) {
        return cached;
      }

      const payload = asRecord(await sendJson("GET", `/videos/${encodeURIComponent(requestId)}`));
      const status = normalizeStatus(stringField(payload, "status") ?? "in_progress");

      if (status === "failed" || status === "canceled" || status === "nsfw") {
        const failed: GenerationStatus = {
          status,
          requestId,
          error: payload.error ?? payload.message ?? "Generation failed",
        };
        await writeJobCache(requestId, failed);
        return failed;
      }

      if (status === "completed") {
        const dlUrl = `${baseUrl}/videos/${encodeURIComponent(requestId)}/content?index=0`;
        const dl = await fetchImpl(dlUrl, { headers: headers(false) });
        if (!dl.ok) {
          throw new PlatformError(dl.status, { detail: `Failed to download video content (${dl.status})` });
        }
        const bytes = new Uint8Array(await dl.arrayBuffer());
        const saved = await saveOutputBytes(requestId, bytes, ".mp4", 0);
        const done: GenerationStatus = {
          status: "completed",
          requestId,
          video: { url: saved.url },
        };
        await writeJobCache(requestId, done);
        return done;
      }

      return { status, requestId };
    },
  };
}

function normalizeStatus(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower === "succeeded" || lower === "done" || lower === "completed") return "completed";
  if (lower === "error" || lower === "failed" || lower === "expired") return "failed";
  if (lower === "cancelled" || lower === "canceled") return "canceled";
  return lower;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringField(value: Record<string, unknown>, key: string): string | undefined {
  const field = value[key];
  return typeof field === "string" ? field : undefined;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function messageFromBody(status: number, body: unknown): string {
  if (status === 401 || status === 402 || status === 403) {
    return formatOpenRouterAuthError(status, "mn");
  }
  const rec = asRecord(body);
  const err = asRecord(rec.error);
  if (typeof err.message === "string" && err.message) return err.message;
  if (typeof rec.detail === "string" && rec.detail) return rec.detail;
  if (typeof rec.message === "string" && rec.message) return rec.message;
  return formatOpenRouterAuthError(status, "mn");
}
