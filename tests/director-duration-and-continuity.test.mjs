import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_TTS_MODEL_ID, TTS_MODELS, getTTSModel } from "../src/audio/tts-models.ts";
import { fitShotDurationsToBudget } from "../src/generation/creative-types.ts";

test("fitShotDurationsToBudget caps inflated 22s shot list to exact 15s budget", () => {
  const inflated = [
    { id: "s1", duration: 8 },
    { id: "s2", duration: 8 },
    { id: "s3", duration: 6 },
  ];
  const fitted = fitShotDurationsToBudget(inflated, 15, { minShotSec: 3 });
  const total = fitted.reduce((acc, s) => acc + s.duration, 0);

  assert.equal(fitted.length, 3);
  assert.ok(total <= 15, `expected total <= 15, got ${total}`);
  assert.ok(
    fitted.every((s) => s.duration >= 3),
    `expected every shot >= 3s, got ${fitted.map((s) => s.duration).join(",")}`,
  );
  // Input array must not be mutated
  assert.deepEqual(
    inflated.map((s) => s.duration),
    [8, 8, 6],
  );
});

test("fitShotDurationsToBudget leaves already-fitting shots untouched", () => {
  const fitting = [
    { id: "s1", duration: 5 },
    { id: "s2", duration: 5 },
    { id: "s3", duration: 5 },
  ];
  const fitted = fitShotDurationsToBudget(fitting, 15, { minShotSec: 3 });
  assert.deepEqual(
    fitted.map((s) => s.duration),
    [5, 5, 5],
  );
});

test("fitShotDurationsToBudget trims excess tail shots when minimum duration cannot fit all shots", () => {
  const tooMany = [
    { id: "s1", duration: 4 },
    { id: "s2", duration: 4 },
    { id: "s3", duration: 4 },
    { id: "s4", duration: 4 },
    { id: "s5", duration: 4 },
  ];
  // 10s budget with 3s minimum can hold at most 3 shots (9s <= 10s)
  const fitted = fitShotDurationsToBudget(tooMany, 10, { minShotSec: 3 });
  const total = fitted.reduce((acc, s) => acc + s.duration, 0);

  assert.equal(fitted.length, 3);
  assert.ok(total <= 10, `expected total <= 10, got ${total}`);
  assert.deepEqual(
    fitted.map((s) => s.id),
    ["s1", "s2", "s3"],
  );
});

test("fitShotDurationsToBudget handles empty input and 6-shot 15s overflow", () => {
  assert.deepEqual(fitShotDurationsToBudget([], 15), []);

  const sixShots = Array.from({ length: 6 }, (_, i) => ({ id: `s${i + 1}`, duration: 4 }));
  const fitted = fitShotDurationsToBudget(sixShots, 15, { minShotSec: 3 });
  const total = fitted.reduce((acc, s) => acc + s.duration, 0);
  assert.equal(fitted.length, 5);
  assert.equal(total, 15);
  assert.deepEqual(
    fitted.map((s) => s.duration),
    [3, 3, 3, 3, 3],
  );
});

test("Canonical TTS_MODELS catalog exposes all 8 developer-selected TTS models", () => {
  assert.equal(TTS_MODELS.length, 8);
  assert.equal(DEFAULT_TTS_MODEL_ID, "google/gemini-3.8-flash-tts");

  const geminiFlash = getTTSModel("google/gemini-3.8-flash-tts");
  assert.equal(geminiFlash.provider, "openrouter");
  assert.equal(geminiFlash.group, "gemini");

  const geminiPro = getTTSModel("google/gemini-2.5-pro-preview-tts");
  assert.equal(geminiPro.provider, "openrouter");

  const elevenV4 = getTTSModel("eleven_v4");
  assert.equal(elevenV4.provider, "elevenlabs");

  const elevenFlash = getTTSModel("eleven_flash_v2_5");
  assert.equal(elevenFlash.provider, "elevenlabs");

  const fallback = getTTSModel("nonexistent-model");
  assert.equal(fallback.id, DEFAULT_TTS_MODEL_ID);
});
