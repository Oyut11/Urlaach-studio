import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const {
  DEFAULT_USD_TO_MNT_RATE,
  estimateWholeVideoBudgetUsd,
  formatCost,
  formatMnt,
  formatUsd,
  usdToMnt,
} = await import("../src/generation/pricing.ts");

test("formatCost shows Mongolian tugrugs for mn locale and USD for en locale", () => {
  assert.equal(formatCost(1.5, "en"), "$1.50");
  assert.equal(formatCost(1.5, "mn", 3500), "~5,250₮");
  assert.equal(formatCost(0, "mn"), "~0₮");
  assert.equal(formatCost(0, "en"), "$0.00");
  assert.equal(formatUsd(2.345), "$2.35");
  assert.equal(formatMnt(1, DEFAULT_USD_TO_MNT_RATE), `~${DEFAULT_USD_TO_MNT_RATE.toLocaleString("en-US")}₮`);
  assert.equal(usdToMnt(-5), 0);
});

test("estimateWholeVideoBudgetUsd sums elements, keyframes, and pending video shots", () => {
  const budget = estimateWholeVideoBudgetUsd({
    missingElementCount: 2,
    missingKeyframeCount: 3,
    pendingVideoShots: [{ duration: 5 }, { duration: 5 }, { duration: 5 }],
    imageModelId: "seedream-5.5", // $0.04 each
    videoModelId: "veo-3.1-fast", // $0.08/s at 720p
    resolution: "720p",
  });
  assert.equal(budget.elementsUsd, 0.08);
  assert.equal(budget.keyframesUsd, 0.12);
  assert.equal(budget.videosUsd, 1.2);
  assert.equal(budget.totalUsd, 1.4);
});
