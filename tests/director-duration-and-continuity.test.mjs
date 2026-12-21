import assert from "node:assert/strict";
import test from "node:test";

import { DEFAULT_TTS_MODEL_ID, TTS_MODELS, getTTSModel } from "../src/audio/tts-models.ts";
import {
  fitShotDurationsToBudget,
  resolveKeyframeContinuityRefs,
} from "../src/generation/creative-types.ts";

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
  assert.ok(TTS_MODELS.every((m) => typeof m.estCostPerLineUsd === "number" && m.estCostPerLineUsd > 0));
});

test("resolveKeyframeContinuityRefs preserves true predecessor on partial resume and targeted re-render", () => {
  // 1. Partial resume: shots 1 & 2 already rendered, shot 3 pending -> gets Shot 1 (anchor) + Shot 2 (true predecessor)
  const partialResumeShots = [
    { id: "s1", keyframeUrl: "/api/media/outputs/s1.png" },
    { id: "s2", keyframeUrl: "/api/media/outputs/s2.png" },
    { id: "s3" },
    { id: "s4" },
  ];
  const s3Refs = resolveKeyframeContinuityRefs({
    allShots: partialResumeShots,
    targetShotId: "s3",
  });
  assert.equal(s3Refs.anchorFrameUrl, "/api/media/outputs/s1.png");
  assert.equal(s3Refs.prevShotFrameUrl, "/api/media/outputs/s2.png");
  assert.deepEqual(s3Refs.refs, ["/api/media/outputs/s1.png", "/api/media/outputs/s2.png"]);
  assert.equal(s3Refs.isAnchorOrigin, false);

  // 2. Targeted single-shot re-render of Shot 3 (its own keyframeUrl cleared) -> still gets Shot 1 + Shot 2
  const rerenderS3 = resolveKeyframeContinuityRefs({
    allShots: [
      { id: "s1", keyframeUrl: "/api/media/outputs/s1.png" },
      { id: "s2", keyframeUrl: "/api/media/outputs/s2.png" },
      { id: "s3", keyframeUrl: undefined },
    ],
    targetShotId: "s3",
  });
  assert.deepEqual(rerenderS3.refs, ["/api/media/outputs/s1.png", "/api/media/outputs/s2.png"]);
  assert.equal(rerenderS3.isAnchorOrigin, false);

  // 3. Targeted re-render of Shot 1 when Shot 2 already exists -> matches Shot 2 to prevent world drift
  const rerenderS1 = resolveKeyframeContinuityRefs({
    allShots: [
      { id: "s1", keyframeUrl: undefined },
      { id: "s2", keyframeUrl: "/api/media/outputs/s2.png" },
    ],
    targetShotId: "s1",
  });
  assert.deepEqual(rerenderS1.refs, ["/api/media/outputs/s2.png"]);
  assert.equal(rerenderS1.isAnchorOrigin, false);

  // 4. Fresh Shot 1 in a brand-new project -> origin anchor with no refs
  const freshS1 = resolveKeyframeContinuityRefs({
    allShots: [{ id: "s1" }, { id: "s2" }, { id: "s3" }],
    targetShotId: "s1",
  });
  assert.deepEqual(freshS1.refs, []);
  assert.equal(freshS1.isAnchorOrigin, true);
});
