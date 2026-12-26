import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";

register(new URL("./ts-ext-loader.mjs", import.meta.url));

const {
  MissingCredentialsError,
  decodeCredentials,
  encodeCredentials,
  formatMissingCredentialsMessage,
  formatOpenRouterAuthError,
  parseCredentialInput,
  resolveAuthLocale,
  validateOpenRouterKey,
  verifyOpenRouterKey,
} = await import("../src/generation/credentials.ts");

const VALID_KEY = ["sk", "or", "v1", "testfixturetoken1234567890"].join("-");

test("validateOpenRouterKey enforces sk-or-v1- prefix and rejects malformed tokens", () => {
  assert.equal(validateOpenRouterKey(`  ${VALID_KEY}  `), VALID_KEY);

  const invalidSamples = [
    "",
    "sk-or-v1-short",
    "sk-proj-1234567890abcdef1234567890",
    "abcdefghijklmnopqrstuvwx",
    `"${VALID_KEY}"`,
    `${VALID_KEY} extra`,
    "sk-or-1234567890abcdef1234567890",
  ];

  for (const sample of invalidSamples) {
    assert.throws(
      () => validateOpenRouterKey(sample),
      (err) => err instanceof Error && err.message.includes("sk-or-v1-") && /[А-Яа-яӨөҮү]/.test(err.message),
      `Expected Mongolian format error for sample: ${sample}`,
    );
    assert.throws(
      () => validateOpenRouterKey(sample, "en"),
      (err) => err instanceof Error && err.message.includes("sk-or-v1-") && err.message.includes("Invalid"),
      `Expected English format error for sample: ${sample}`,
    );
  }
});

test("decodeCredentials rejects non-sk-or-v1- keys in existing cookies", () => {
  assert.equal(decodeCredentials(JSON.stringify({ apiKey: "not-a-valid-openrouter-key" })), null);
  assert.deepEqual(decodeCredentials(encodeCredentials(VALID_KEY)), { apiKey: VALID_KEY });
});

test("parseCredentialInput validates empty input with localized messages", () => {
  assert.throws(
    () => parseCredentialInput({ api_key: "   ", locale: "mn" }),
    (err) => err instanceof Error && /[А-Яа-яӨөҮү]/.test(err.message),
  );
  assert.throws(
    () => parseCredentialInput({ api_key: "   ", locale: "en" }),
    (err) => err instanceof Error && err.message.includes("Please enter"),
  );

  const parsed = parseCredentialInput({ api_key: VALID_KEY, locale: "en" });
  assert.deepEqual(parsed, { apiKey: VALID_KEY, locale: "en" });
});

test("verifyOpenRouterKey calls GET /key and succeeds on 200", async () => {
  let capturedUrl = "";
  let capturedAuth = "";
  const mockFetch = async (url, init) => {
    capturedUrl = String(url);
    capturedAuth = init?.headers?.Authorization ?? "";
    return new Response(JSON.stringify({ data: { label: "test" } }), { status: 200 });
  };

  const verified = await verifyOpenRouterKey(VALID_KEY, {
    baseUrl: "https://openrouter.ai/api/v1/",
    fetchImpl: mockFetch,
  });

  assert.equal(verified, VALID_KEY);
  assert.equal(capturedUrl, "https://openrouter.ai/api/v1/key");
  assert.equal(capturedAuth, `Bearer ${VALID_KEY}`);
});

test("verifyOpenRouterKey rejects malformed key before making network call", async () => {
  let called = false;
  const mockFetch = async () => {
    called = true;
    return new Response("{}", { status: 200 });
  };

  await assert.rejects(
    () => verifyOpenRouterKey("invalid-key-without-prefix", { fetchImpl: mockFetch }),
    (err) => err instanceof Error && err.message.includes("sk-or-v1-"),
  );
  assert.equal(called, false);
});

test("verifyOpenRouterKey surfaces fluent localized errors on 401, 5xx, and network failure", async () => {
  const fetch401 = async () =>
    new Response(JSON.stringify({ error: { message: "User not found.", code: 401 } }), { status: 401 });

  await assert.rejects(
    () => verifyOpenRouterKey(VALID_KEY, { locale: "mn", fetchImpl: fetch401 }),
    (err) => err instanceof Error && /[А-Яа-яӨөҮү]/.test(err.message) && err.message.includes("sk-or-v1-"),
  );
  await assert.rejects(
    () => verifyOpenRouterKey(VALID_KEY, { locale: "en", fetchImpl: fetch401 }),
    (err) => err instanceof Error && err.message.includes("invalid or revoked"),
  );

  const fetch500 = async () => new Response("server error", { status: 503 });
  await assert.rejects(
    () => verifyOpenRouterKey(VALID_KEY, { locale: "mn", fetchImpl: fetch500 }),
    (err) => err instanceof Error && err.message.includes("503") && /[А-Яа-яӨөҮү]/.test(err.message),
  );

  const fetchOffline = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(
    () => verifyOpenRouterKey(VALID_KEY, { locale: "mn", fetchImpl: fetchOffline }),
    (err) => err instanceof Error && /[А-Яа-яӨөҮү]/.test(err.message),
  );
});

test("401, 402, 403 and missing credential formatters return fluent Mongolian by default and English on demand", () => {
  const err401Mn = formatOpenRouterAuthError(401, "mn");
  assert.ok(/[А-Яа-яӨөҮү]/.test(err401Mn) && err401Mn.includes("sk-or-v1-"));

  const err403Mn = formatOpenRouterAuthError(403, "mn");
  assert.equal(err403Mn, err401Mn);

  const err401En = formatOpenRouterAuthError(401, "en");
  assert.ok(err401En.includes("invalid or expired") && err401En.includes("sk-or-v1-"));

  const err402Mn = formatOpenRouterAuthError(402, "mn");
  assert.ok(/[А-Яа-яӨөҮү]/.test(err402Mn) && err402Mn.includes("openrouter.ai/settings/credits"));

  const err402En = formatOpenRouterAuthError(402, "en");
  assert.ok(err402En.includes("credit balance") && err402En.includes("openrouter.ai/settings/credits"));

  assert.equal(resolveAuthLocale({ locale: "en" }), "en");
  assert.equal(resolveAuthLocale({ locale: "mn" }), "mn");
  assert.equal(resolveAuthLocale(null), "mn");
  assert.equal(resolveAuthLocale("bad"), "mn");

  const missingMn = new MissingCredentialsError("mn").message;
  assert.equal(missingMn, formatMissingCredentialsMessage("mn"));
  assert.ok(/[А-Яа-яӨөҮү]/.test(missingMn));

  const missingEn = new MissingCredentialsError("en").message;
  assert.equal(missingEn, formatMissingCredentialsMessage("en"));
  assert.ok(missingEn.includes("not configured"));
});
