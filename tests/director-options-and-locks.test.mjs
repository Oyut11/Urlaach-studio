import assert from "node:assert/strict";
import test from "node:test";

import {
  aspectRatioToCss,
  commentMentionsDuration,
  compileLockedStyleDirective,
  resolveEffectiveAspectRatio,
} from "../src/generation/creative-types.ts";
import { getProcessLabel } from "../src/openhiggsfield/director/agent-process.ts";

test("commentMentionsDuration matches both English and Mongolian Cyrillic terms", () => {
  assert.equal(commentMentionsDuration("15 секунд болго"), true);
  assert.equal(commentMentionsDuration("богиносго"), true);
  assert.equal(commentMentionsDuration("хугацааг уртасга"), true);
  assert.equal(commentMentionsDuration("5с болгож өөрчил"), true);
  assert.equal(commentMentionsDuration("Make it 12s"), true);
  assert.equal(commentMentionsDuration("Change duration to 10 seconds"), true);

  assert.equal(commentMentionsDuration("Сүүдэр багасгаж дулаан гэрэл нэм"), false);
  assert.equal(commentMentionsDuration("Add golden hour rim lighting"), false);
});

test("resolveEffectiveAspectRatio and aspectRatioToCss preserve 4:5 and resolve auto", () => {
  assert.equal(resolveEffectiveAspectRatio("4:5", "social_content"), "4:5");
  assert.equal(aspectRatioToCss("4:5", "social_content"), "4 / 5");
  assert.equal(resolveEffectiveAspectRatio("21:9", "short_film"), "21:9");
  assert.equal(aspectRatioToCss("21:9", "short_film"), "21 / 9");
  assert.equal(resolveEffectiveAspectRatio("auto", "microdrama"), "9:16");
  assert.equal(resolveEffectiveAspectRatio("auto", "short_film"), "16:9");
});

test("compileLockedStyleDirective preserves user-locked style verbatim", () => {
  const out = compileLockedStyleDirective(
    {
      styleId: "anim-04",
      titleEn: "Painterly 3D Animation",
      directive: "Hand-painted oil brushstrokes layered onto sculpted 3D forms",
      references: "Arcane, Fortiche",
      lockedByUser: true,
    },
    "Photorealistic 35mm film",
  );
  assert.match(out, /Visual Style: Painterly 3D Animation/);
  assert.match(out, /Hand-painted oil brushstrokes/);
  assert.match(out, /Aesthetic references: Arcane, Fortiche/);
  assert.doesNotMatch(out, /Photorealistic 35mm/);
});

test("getProcessLabel distinguishes active, done, error, and cancelled states", () => {
  assert.equal(getProcessLabel("generating_images", "active", true), "Зураг үүсгэж байна");
  assert.equal(getProcessLabel("generating_images", "done", true), "Гол зургууд бэлэн боллоо");
  assert.equal(getProcessLabel("generating_images", "error", true), "Гол зураг үүсгэхэд алдаа гарлаа");
  assert.equal(getProcessLabel("generating_images", "cancelled", true), "Зураг үүсгэх ажил зогслоо");
  assert.equal(getProcessLabel("generating_images", "error", false), "Failed to generate keyframes");
  assert.equal(getProcessLabel("generating_images", "cancelled", false), "Keyframe generation stopped");
});
