import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const storageDir = mkdtempSync(path.join(tmpdir(), "urlaach-spend-test-"));
process.env.URLAACH_STORAGE_DIR = storageDir;

const {
  assertSpendAllowed,
  dailySpendCapUsd,
  getSpendSummary,
  recordSpend,
  resolveDailySpendCap,
  setDailySpendCapUsd,
  SpendCapError,
} = await import("../src/generation/spend.ts");

const ENV_KEY = "URLAACH_DAILY_SPEND_CAP_USD";
const savedCap = process.env[ENV_KEY];

test.after(() => {
  if (savedCap === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = savedCap;
  rmSync(storageDir, { recursive: true, force: true });
});

test("dailySpendCapUsd parses env: unset->default, 0->disabled, N->cap, invalid->default", () => {
  delete process.env[ENV_KEY];
  assert.equal(dailySpendCapUsd(), 20);
  process.env[ENV_KEY] = "";
  assert.equal(dailySpendCapUsd(), 20);
  process.env[ENV_KEY] = "0";
  assert.equal(dailySpendCapUsd(), null);
  process.env[ENV_KEY] = "7.5";
  assert.equal(dailySpendCapUsd(), 7.5);
  process.env[ENV_KEY] = "abc";
  assert.equal(dailySpendCapUsd(), 20);
  process.env[ENV_KEY] = "-3";
  assert.equal(dailySpendCapUsd(), 20);
});

test("recordSpend + getSpendSummary round-trips events and tolerates torn lines", async () => {
  delete process.env[ENV_KEY];
  await recordSpend({ modelId: "seedream-5.5", surface: "image", estUsd: 0.04, requestId: "r1" });
  await recordSpend({ modelId: "veo-3.1-lite", surface: "video", estUsd: 0.25 });

  const summary = await getSpendSummary();
  assert.equal(summary.capUsd, 20);
  assert.equal(summary.eventCount, 2);
  assert.ok(Math.abs(summary.totalUsd - 0.29) < 1e-6);
  assert.equal(summary.recent[0].requestId, undefined);
  assert.equal(summary.recent[1].requestId, "r1");

  // Simulate an interrupted append: a torn final JSONL line must not break reads.
  const day = summary.day;
  const ledger = path.join(storageDir, "spend", `events-${day}.jsonl`);
  writeFileSync(ledger, '{"ts":"x","estUsd":', { flag: "a" });
  const after = await getSpendSummary();
  assert.equal(after.eventCount, 2);
  assert.ok(Math.abs(after.totalUsd - 0.29) < 1e-6);
});

test("assertSpendAllowed enforces the daily cap at the boundary", async () => {
  const summary = await getSpendSummary();
  const dayTotal = summary.totalUsd;
  // seedream-5.5 image estimate is a flat $0.04 per generation.
  const est = 0.04;

  // Boundary: dayTotal + est == cap -> allowed (strictly-greater comparison).
  process.env[ENV_KEY] = String(Number((dayTotal + est).toFixed(4)));
  const allowed = await assertSpendAllowed("seedream-5.5", {});
  assert.equal(allowed, est);

  // One cent under -> the same request must throw SpendCapError.
  process.env[ENV_KEY] = String(Number((dayTotal + est - 0.01).toFixed(4)));
  await assert.rejects(
    assertSpendAllowed("seedream-5.5", {}),
    (err) => {
      assert.ok(err instanceof SpendCapError);
      assert.equal(err.capUsd, Number((dayTotal + est - 0.01).toFixed(4)));
      return true;
    },
  );

  // Cap disabled (0) -> always allowed regardless of recorded spend.
  process.env[ENV_KEY] = "0";
  const uncapped = await assertSpendAllowed("seedream-5.5", {});
  assert.equal(uncapped, est);
});

test("setDailySpendCapUsd persists user cap and takes precedence over env", async () => {
  process.env[ENV_KEY] = "50";
  await setDailySpendCapUsd(12.5);
  const resolved = await resolveDailySpendCap();
  assert.equal(resolved.capUsd, 12.5);
  assert.equal(resolved.source, "settings");

  const summary = await getSpendSummary();
  assert.equal(summary.capUsd, 12.5);
  assert.equal(summary.capSource, "settings");

  // 0 disables the limit (persisted as null).
  await setDailySpendCapUsd(0);
  const disabled = await resolveDailySpendCap();
  assert.equal(disabled.capUsd, null);
  assert.equal(disabled.source, "settings");

  // Invalid values must be rejected.
  await assert.rejects(setDailySpendCapUsd(-5));
  await assert.rejects(setDailySpendCapUsd(Number.NaN));
});
