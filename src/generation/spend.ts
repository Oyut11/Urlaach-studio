import { appendFile, mkdir, readFile } from "node:fs/promises";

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
 * `URLAACH_DAILY_SPEND_CAP_USD` controls the ceiling:
 * - unset  -> default cap of $20.00/day
 * - `0`    -> guardrail disabled (ledger still records)
 * - `N`    -> custom daily cap in USD
 */

const DEFAULT_DAILY_CAP_USD = 20;
const CAP_ENV = "URLAACH_DAILY_SPEND_CAP_USD";
/** Float-tolerance for the cap comparison so exact-boundary totals aren't rejected. */
const CAP_EPSILON_USD = 1e-9;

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
  eventCount: number;
  recent: SpendEvent[];
};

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
  const events = await readDayEvents(day);
  const totalUsd = events.reduce((sum, e) => sum + e.estUsd, 0);
  return {
    day,
    totalUsd: Number(totalUsd.toFixed(4)),
    capUsd: dailySpendCapUsd(),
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
        `Raise URLAACH_DAILY_SPEND_CAP_USD or wait until tomorrow.`,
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
  const cap = dailySpendCapUsd();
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
