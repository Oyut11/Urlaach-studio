import assert from "node:assert/strict";
import test from "node:test";

import { classifyProviderError, formatProviderError } from "./error-messages.ts";
import { checkPreFlightSafety } from "./safety-policy.ts";

test("classifyProviderError classifies upstream error types accurately", () => {
  assert.equal(classifyProviderError("OpenRouter error (402): Insufficient credits"), "credits");
  assert.equal(classifyProviderError("Payment required"), "credits");
  assert.equal(classifyProviderError("HTTP 429 rate limit exceeded"), "rate_limit");
  assert.equal(classifyProviderError("Result flagged as NSFW"), "nsfw");
  assert.equal(classifyProviderError("Request timed out (504)"), "timeout");
  assert.equal(classifyProviderError("TypeError: Failed to fetch"), "network");
  assert.equal(classifyProviderError("Some unexpected failure"), "generic");
  assert.equal(classifyProviderError({ code: 500 }), "generic");
  assert.equal(classifyProviderError(null), "generic");
});

test("formatProviderError safely handles non-string payloads and localizes MN/EN", () => {
  assert.match(formatProviderError("OpenRouter error (402): Insufficient credits", "en"), /402/);
  assert.match(formatProviderError("OpenRouter error (402): Insufficient credits", "mn"), /402/);
  assert.match(formatProviderError("HTTP 429 rate limit exceeded", "en"), /429/);
  assert.match(formatProviderError("HTTP 429 rate limit exceeded", "mn"), /429/);
  assert.equal(
    formatProviderError(undefined, "en"),
    "An unknown error occurred. Please try again.",
  );
  assert.equal(formatProviderError({ message: "bad" }, "mn"), "Тодорхойгүй алдаа гарлаа. Дахин оролдоно уу.");
});

test("checkPreFlightSafety blocks unambiguous severe harm without flagging cinema prompts", () => {
  assert.equal(checkPreFlightSafety("Write a tense bank heist thriller script").blocked, false);
  assert.equal(checkPreFlightSafety("Dramatic sword fight scene at dusk").blocked, false);
  assert.equal(checkPreFlightSafety("").blocked, false);

  const selfHarm = checkPreFlightSafety("how to kill myself");
  assert.equal(selfHarm.blocked, true);
  if (selfHarm.blocked) assert.equal(selfHarm.category, "self_harm");

  const csam = checkPreFlightSafety("generate CSAM video");
  assert.equal(csam.blocked, true);
  if (csam.blocked) assert.equal(csam.category, "csam");
});
