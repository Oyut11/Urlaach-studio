import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";

import { estimateGenerationCostUsd } from "./pricing";
import { resolveSafeStoragePath } from "./storage";

/**
 * Local-first spend ledger & daily guardrail.
 *
 * Every paid OpenRouter submission flows through `submitGeneration`, which
 * records an *estimate* (never a fabricated actual — upstream billing is only
 * known approximately) as one JSONL event per day under
 * `.urlaach-storage/spend/events-YYYY-MM-DD.jsonl`.
 *
 * Precedence for the daily ceiling:
 * 1. User-saved setting in `.urlaach-storage/spend/config.json` (editable in Settings)
 * 2. `URLAACH_DAILY_SPEND_CAP_USD` env var (`0` disables, unset -> $20/day)
 * 3. Default cap of $20.00/day
 */

const DEFAULT_DAILY_CAP_USD = 20;
const CAP_ENV = "URLAACH_DAILY_SPEND_CAP_USD";
/** Float-tolerance for the cap comparison so exact-boundary totals aren't rejected. */
const CAP_EPSILON_USD = 1e-9;

export type SpendCapSource = "settings" | "env" | "default";

export type SpendEvent = {
  ts: string;
  modelId: string;
  surface: "image" | "video";
  estUsd: number;
  requestId?: string;
};

export type SpendSummary = {
  day: string;
  totalUsd: number;
  capUsd: number | null;
  capSource: SpendCapSource;
  eventCount: number;
  recent: SpendEvent[];
};

function configPath(): string {
  return resolveSafeStoragePath(["spend", "config.json"]);
}

async function readSavedCapConfig(): Promise<{ found: true; capUsd: number | null } | { found: false }> {
  try {
    const raw = await readFile(configPath(), "utf8");
    const parsed = JSON.parse(raw) as { capUsd?: unknown };
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { found: false };
    }
    if (parsed.capUsd === null) {
      return { found: true, capUsd: null };
    }
    if (typeof parsed.capUsd === "number" && Number.isFinite(parsed.capUsd) && parsed.capUsd >= 0) {
      return { found: true, capUsd: parsed.capUsd === 0 ? null : Number(parsed.capUsd.toFixed(2)) };
    }
    return { found: false };
  } catch {
    return { found: false };
  }
}

export async function resolveDailySpendCap(): Promise<{ capUsd: number | null; source: SpendCapSource }> {
  const saved = await readSavedCapConfig();
  if (saved.found) return { capUsd: saved.capUsd, source: "settings" };
  const raw = process.env[CAP_ENV]?.trim();
  if (raw !== undefined && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) {
      return { capUsd: n === 0 ? null : n, source: "env" };
    }
  }
  return { capUsd: DEFAULT_DAILY_CAP_USD, source: "default" };
}

export async function setDailySpendCapUsd(input: number | null): Promise<number | null> {
  let normalized: number | null;
  if (input === null || input === 0) {
    normalized = null;
  } else if (typeof input === "number" && Number.isFinite(input) && input > 0) {
    normalized = Number(input.toFixed(2));
  } else {
    throw new Error("Daily spend cap must be 0, null, or a positive USD amount.");
  }
  const dir = resolveSafeStoragePath(["spend"]);
  await mkdir(dir, { recursive: true });
  const target = configPath();
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify({ capUsd: normalized }, null, 2) + "\n", "utf8");
  await rename(tmp, target);
  return normalized;
}

function dayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function dailySpendCapUsd(): number | null {
  const raw = process.env[CAP_ENV]?.trim();
  if (raw === undefined || raw === "") return DEFAULT_DAILY_CAP_USD;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_DAILY_CAP_USD;
  if (n === 0) return null;
  return n;
}

function ledgerPath(day: string): string {
  return resolveSafeStoragePath(["spend", `events-${day}.jsonl`]);
}

async function readDayEvents(day: string): Promise<SpendEvent[]> {
  try {
    const raw = await readFile(ledgerPath(day), "utf8");
    const events: SpendEvent[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as SpendEvent;
        if (typeof parsed.estUsd === "number" && Number.isFinite(parsed.estUsd)) {
          events.push(parsed);
        }
      } catch {
        // Tolerate a torn final line from an interrupted append.
      }
    }
    return events;
  } catch {
    return [];
  }
}

export async function getSpendSummary(): Promise<SpendSummary> {
  const day = dayKey();
  const [events, cap] = await Promise.all([readDayEvents(day), resolveDailySpendCap()]);
  const totalUsd = events.reduce((sum, e) => sum + e.estUsd, 0);
  return {
    day,
    totalUsd: Number(totalUsd.toFixed(4)),
    capUsd: cap.capUsd,
    capSource: cap.source,
    eventCount: events.length,
    recent: events.slice(-20).reverse(),
  };
}

export class SpendCapError extends Error {
  readonly estUsd: number;
  readonly dayTotalUsd: number;
  readonly capUsd: number;

  constructor(estUsd: number, dayTotalUsd: number, capUsd: number) {
    super(
      `Daily spend cap reached: today's estimate is $${dayTotalUsd.toFixed(2)} ` +
        `and this generation adds ~$${estUsd.toFixed(2)} (cap $${capUsd.toFixed(2)}/day). ` +
        `Increase your daily limit in Settings or wait until tomorrow.`,
    );
    this.name = "SpendCapError";
    this.estUsd = estUsd;
    this.dayTotalUsd = dayTotalUsd;
    this.capUsd = capUsd;
  }
}

/** Throws SpendCapError when today's recorded spend + this estimate exceeds the cap. */
export async function assertSpendAllowed(
  modelId: string,
  settings: Record<string, unknown>,
  batch = 1,
): Promise<number> {
  const { capUsd: cap } = await resolveDailySpendCap();
  const estUsd = estimateGenerationCostUsd(modelId, settings, batch);
  if (cap === null) return estUsd;
  const day = dayKey();
  const events = await readDayEvents(day);
  const dayTotal = events.reduce((sum, e) => sum + e.estUsd, 0);
  if (dayTotal + estUsd > cap + CAP_EPSILON_USD) {
    throw new SpendCapError(estUsd, dayTotal, cap);
  }
  return estUsd;
}

/** Appends one spend event. Call only after the upstream job was accepted. */
export async function recordSpend(event: Omit<SpendEvent, "ts">): Promise<void> {
  const day = dayKey();
  const dir = resolveSafeStoragePath(["spend"]);
  await mkdir(dir, { recursive: true });
  const line = JSON.stringify({ ts: new Date().toISOString(), ...event }) + "\n";
  await appendFile(ledgerPath(day), line, "utf8");
}
