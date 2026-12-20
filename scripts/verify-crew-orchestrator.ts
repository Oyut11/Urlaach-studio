/**
 * Verification suite for the Chapter Crew Orchestrator (zero paid API calls).
 * Run with: npx tsx scripts/verify-crew-orchestrator.ts
 */
import assert from "node:assert/strict";

import { clampDurationForModel } from "../src/generation/catalog/openrouter-models";
import {
  estimateChapterBatchCostUsd,
  pickFittedShotDuration,
  runBatchElementSheetsCrew,
  runBatchKeyframesCrew,
  runBatchVideosCrew,
  runBatchVoiceCrew,
} from "../src/generation/crew-orchestrator";
import type { ProjectChapter } from "../src/generation/stores/chapters";
import type { StudioElement } from "../src/generation/stores/elements";
import { useProjects } from "../src/generation/stores/projects";
import type { StoryboardShot } from "../src/generation/stores/storyboard";
import {
  buildShotRevisionPatch,
  deriveDirectorStage,
} from "../src/openhiggsfield/director/director-helpers";

async function main() {
  // 1. Voice duration auto-fit & clamping checks
  const fitVeo = pickFittedShotDuration(6.7, "veo-3.1-lite");
  assert.equal(fitVeo.duration, 8, "6.7s + 0.4s buffer should fit 8s on Veo 3.1 Lite");
  assert.equal(fitVeo.clipped, false);

  const fitVeoClip = pickFittedShotDuration(11.0, "veo-3.1-lite");
  assert.equal(fitVeoClip.duration, 8, "11s on Veo 3.1 Lite must cap at 8s");
  assert.equal(fitVeoClip.clipped, true, "11s on 8s model must flag clipped=true");

  const fitSeedance = pickFittedShotDuration(9.2, "seedance-2.5");
  assert.equal(fitSeedance.duration, 10, "9.2s + 0.4s should fit 10s on Seedance 2.5");
  assert.equal(fitSeedance.clipped, false);

  const fitZero = pickFittedShotDuration(0, "veo-3.1-lite");
  assert.equal(fitZero.duration, 8, "Zero spoken duration should fall back to model default");
  assert.equal(fitZero.clipped, false);

  const clampedOdd = clampDurationForModel(7, "veo-3.1-lite");
  assert.equal(clampedOdd.duration, 8, "7s should snap to 8s on step-2 Veo 3.1 Lite");
  assert.equal(clampedOdd.clamped, true);

  const clampedOver = clampDurationForModel(15, "veo-3.1-lite");
  assert.equal(clampedOver.duration, 8, "15s should clamp to 8s max on Veo 3.1 Lite");
  assert.equal(clampedOver.clamped, true);

  // 2. Test fixtures
  const chapter: ProjectChapter = {
    id: "ch-2",
    index: 1,
    title: "Бүлэг 2",
    summary: "Өрнөл",
    targetDuration: 60,
    status: "shots_ready",
    continuityFromPrev: true,
  };

  const shots: StoryboardShot[] = [
    {
      id: "s1",
      chapterId: "ch-2",
      title: "Үзэгдэл 1",
      duration: 6,
      prompt: "Opening hero frame",
      subtitle: "Энэ бол эхний өгүүлбэр.",
      modelId: "veo-3.1-lite",
      keyframeUrl: "/api/media/kf1.png",
      keyframeApproved: true,
    },
    {
      id: "s2",
      chapterId: "ch-2",
      title: "Үзэгдэл 2",
      duration: 6,
      prompt: "Second shot unapproved",
      subtitle: "Энэ бол хоёр дахь өгүүлбэр.",
      modelId: "veo-3.1-lite",
      keyframeUrl: "/api/media/kf2.png",
      keyframeApproved: false,
      voiceAudioUrl: "/api/media/existing-voice.wav",
    },
    {
      id: "s3",
      chapterId: "ch-2",
      title: "Үзэгдэл 3",
      duration: 6,
      prompt: "Third shot missing keyframe",
      subtitle: "Гурав дахь өгүүлбэр.",
      modelId: "veo-3.1-lite",
      keyframeApproved: false,
    },
    {
      id: "s4",
      chapterId: "ch-2",
      title: "Үзэгдэл 4",
      duration: 6,
      prompt: "Already rendered shot",
      subtitle: "",
      modelId: "veo-3.1-lite",
      keyframeUrl: "/api/media/kf4.png",
      keyframeApproved: true,
      videoUrl: "/api/media/existing-v4.mp4",
    },
  ];

  // 3. Batch cost counts only pending items & respects approval gate
  const vidCost = estimateChapterBatchCostUsd({ kind: "videos", modelId: "veo-3.1-lite", shots });
  assert.equal(vidCost.count, 1, "Only s1 is keyframeApproved & unrendered");
  assert.ok(vidCost.totalUsd > 0, "Video batch cost must be grounded > 0");

  const kfCost = estimateChapterBatchCostUsd({ kind: "keyframes", modelId: "seedream-5.5", shots });
  assert.equal(kfCost.count, 1, "Only s3 is missing a keyframe");
  assert.ok(kfCost.totalUsd > 0, "Keyframe batch cost must be grounded > 0");

  // 4. Batch Voice Crew: skips s2 (voiced) & s4 (empty subtitle), auto-fits s1, warns on missing durationSec
  const voicePatches: Array<{ shotId: string; patch: Partial<StoryboardShot> }> = [];
  const voiceResult = await runBatchVoiceCrew({
    projectId: "p1",
    shots,
    videoModelId: "veo-3.1-lite",
    updateShot: (_pid, shotId, patch) => voicePatches.push({ shotId, patch }),
    deps: {
      synthesizeTts: async (payload) => ({
        url: `/api/media/${payload.shotId}.wav`,
        // s1 returns measured 6.5s; s3 omits durationSec to test operational transparency warning
        ...(payload.shotId === "s1" ? { durationSec: 6.5 } : {}),
      }),
    },
  });
  assert.equal(voiceResult.completed, 2);
  assert.equal(voiceResult.skipped, 2);
  assert.equal(
    voiceResult.warnings.length,
    1,
    "Missing TTS durationSec must emit a transparency warning instead of failing silently",
  );
  const s1Voice = voicePatches.find((p) => p.shotId === "s1");
  assert.equal(s1Voice?.patch.duration, 8, "s1 6.5s+0.4s should auto-fit to 8s");

  // 5. Batch Element Sheets Crew: skips narrator & already-imaged character, renders missing location
  const elements: StudioElement[] = [
    {
      id: "el-1",
      kind: "character",
      name: "Баатар",
      handle: "baatar",
      description: "Гол дүр",
      imageUrl: "/api/media/baatar.png",
      createdAt: 1,
    },
    {
      id: "el-2",
      kind: "location",
      name: "Тал нутаг",
      handle: "steppe",
      description: "Өргөн уудам тал",
      createdAt: 2,
    },
    {
      id: "el-3",
      kind: "narrator",
      name: "Өгүүлэгч",
      handle: "narrator",
      description: "Дуу хоолой",
      createdAt: 3,
    },
  ];
  const elPatches: Array<{ id: string; url?: string }> = [];
  const elResult = await runBatchElementSheetsCrew({
    elements,
    imageModelId: "seedream-5.5",
    aspectRatio: "9:16",
    updateElement: (id, patch) => elPatches.push({ id, url: patch.imageUrl }),
    deps: {
      submit: async () => ({ status: "queued", requestId: "req-el-1", statusUrl: "", cancelUrl: "" }),
      watch: async (requestId) => ({
        status: "completed",
        requestId,
        images: [{ url: "/api/media/steppe-sheet.png" }],
      }),
    },
  });
  assert.equal(elResult.completed, 1);
  assert.equal(elResult.skipped, 1);
  assert.deepEqual(elPatches, [{ id: "el-2", url: "/api/media/steppe-sheet.png" }]);

  // 6. Batch Keyframes Crew: only runs s3, sets keyframeApproved: false
  const kfPatches: Array<{ shotId: string; patch: Partial<StoryboardShot> }> = [];
  const kfResult = await runBatchKeyframesCrew({
    projectId: "p1",
    chapter,
    shots,
    elements,
    presets: { filmSetup: "auto", camera: "auto", colorPalette: "auto", lighting: "auto" },
    prevChapterLastFrameUrl: "/api/media/ch1-last.png",
    imageModelId: "seedream-5.5",
    aspectRatio: "9:16",
    updateShot: (_pid, shotId, patch) => kfPatches.push({ shotId, patch }),
    deps: {
      submit: async () => ({ status: "queued", requestId: "req-kf-1", statusUrl: "", cancelUrl: "" }),
      watch: async (requestId) => ({
        status: "completed",
        requestId,
        images: [{ url: "/api/media/new-kf3.png" }],
      }),
    },
  });
  assert.equal(kfResult.completed, 1);
  assert.equal(kfResult.skipped, 3);
  assert.equal(kfPatches[0]?.patch.keyframeApproved, false, "Generated keyframes must arrive unapproved");

  // 7. Batch Videos Crew: strictly refuses unapproved s2 & s3 and already-rendered s4; only submits s1
  const vidSubmitted: string[] = [];
  const vidPatches: Array<{ shotId: string; patch: Partial<StoryboardShot> }> = [];
  const vidResult = await runBatchVideosCrew({
    projectId: "p1",
    chapter,
    shots,
    elements,
    presets: { filmSetup: "auto", camera: "auto", colorPalette: "auto", lighting: "auto" },
    videoModelId: "veo-3.1-lite",
    aspectRatio: "9:16",
    updateShot: (_pid, shotId, patch) => vidPatches.push({ shotId, patch }),
    deps: {
      submit: async (plane) => {
        vidSubmitted.push(plane.media.start?.[0]?.url ?? "");
        return { status: "queued", requestId: "req-v-1", statusUrl: "", cancelUrl: "" };
      },
      watch: async (requestId) => ({
        status: "completed",
        requestId,
        video: { url: "/api/media/new-v1.mp4" },
      }),
    },
  });
  assert.equal(vidResult.completed, 1);
  assert.equal(vidResult.skipped, 3);
  assert.deepEqual(vidSubmitted, ["/api/media/kf1.png"], "Only approved unrendered s1 may be dispatched");
  assert.equal(vidPatches[0]?.patch.videoUrl, "/api/media/new-v1.mp4");
  assert.ok(vidResult.warnings.length >= 1, "Unapproved shots should produce a clear warning");

  // 8. AbortSignal cancellation check: pre-aborted signal dispatches zero jobs
  const abortedCtrl = new AbortController();
  abortedCtrl.abort();
  let abortSubmits = 0;
  const abortedResult = await runBatchVideosCrew({
    projectId: "p1",
    chapter,
    shots,
    elements,
    presets: { filmSetup: "auto", camera: "auto", colorPalette: "auto", lighting: "auto" },
    videoModelId: "veo-3.1-lite",
    aspectRatio: "9:16",
    updateShot: () => {},
    signal: abortedCtrl.signal,
    deps: {
      submit: async () => {
        abortSubmits += 1;
        return { status: "queued", requestId: "never", statusUrl: "", cancelUrl: "" };
      },
    },
  });
  assert.equal(abortSubmits, 0, "Aborted crew must not dispatch any paid jobs");
  assert.equal(abortedResult.cancelled, true);

  // 9. Director Studio shot revision patch invalidation checks (PR #6 Findings #2 & #5)
  const baseShot = {
    title: "Үзэгдэл 1",
    duration: 8,
    prompt: "Original prompt",
    subtitle: "Анхны текст",
  };

  const kfRevPatch = buildShotRevisionPatch(baseShot, {
    prompt: "Warmer golden light",
    regenerateTarget: "keyframe",
  });
  assert.equal(kfRevPatch.keyframeUrl, undefined, "Keyframe revision must clear stale keyframeUrl");
  assert.equal(kfRevPatch.keyframeApproved, false, "Keyframe revision must revoke keyframeApproved");
  assert.equal(kfRevPatch.videoUrl, undefined, "Keyframe revision must clear stale videoUrl");
  assert.equal("voiceAudioUrl" in kfRevPatch, false, "Unchanged subtitle must preserve voiceAudioUrl");

  const vidRevPatch = buildShotRevisionPatch(baseShot, {
    prompt: "Slower dolly push",
    regenerateTarget: "video",
  });
  assert.equal("keyframeUrl" in vidRevPatch, false, "Video-only revision should keep keyframeUrl");
  assert.equal(vidRevPatch.videoUrl, undefined, "Video revision must clear stale videoUrl");

  const voiceRevPatch = buildShotRevisionPatch(baseShot, {
    prompt: "Original prompt",
    subtitle: "Шинэ өгүүлбэр",
    duration: 10,
    regenerateTarget: "voice",
  });
  assert.equal(voiceRevPatch.voiceAudioUrl, undefined, "Voice revision must clear stale voiceAudioUrl");
  assert.equal(voiceRevPatch.videoUrl, undefined, "Duration change during voice revision must clear stale videoUrl");

  // 10. Model-aware clamping: Veo 3.1 Lite stays <= 8s while Seedance 2.5 supports 15s
  assert.equal(clampDurationForModel(15, "veo-3.1-lite").duration, 8);
  assert.equal(clampDurationForModel(15, "seedance-2.5").duration, 15);

  // 11. 4-Stage Co-Working Flow: Conversation -> Plan -> Execution -> Deliver
  assert.equal(
    deriveDirectorStage({ hasFinalVideo: false, hasScenesOrChapters: false, hasPendingPlan: false }),
    "conversation",
  );
  assert.equal(
    deriveDirectorStage({ hasFinalVideo: false, hasScenesOrChapters: false, hasPendingPlan: true }),
    "plan",
  );
  assert.equal(
    deriveDirectorStage({ hasFinalVideo: false, hasScenesOrChapters: true, hasPendingPlan: true }),
    "execution",
  );
  assert.equal(
    deriveDirectorStage({ hasFinalVideo: true, hasScenesOrChapters: true, hasPendingPlan: true }),
    "deliver",
  );

  // 12. Projects store edit & delete lifecycle checks
  useProjects.getState().createProject("Төсөл А");
  const projA = useProjects.getState().projects[0]!;
  useProjects.getState().updateProject(projA.id, {
    name: "Төсөл А — Шинэчилсэн",
    aspectRatio: "16:9",
    targetDuration: 300,
    concept: "5 минутын баримтат кино",
  });
  const editedA = useProjects.getState().projects.find((p) => p.id === projA.id)!;
  assert.equal(editedA.name, "Төсөл А — Шинэчилсэн");
  assert.equal(editedA.aspectRatio, "16:9");
  assert.equal(editedA.targetDuration, 300);
  // Blank name must preserve existing title
  useProjects.getState().updateProject(projA.id, { name: "   " });
  assert.equal(
    useProjects.getState().projects.find((p) => p.id === projA.id)!.name,
    "Төсөл А — Шинэчилсэн",
  );
  // Deleting active project switches activeProjectId to a surviving project
  useProjects.getState().deleteProject(projA.id);
  assert.equal(useProjects.getState().projects.some((p) => p.id === projA.id), false);
  assert.ok(useProjects.getState().projects.length >= 1);
  assert.ok(
    useProjects
      .getState()
      .projects.some((p) => p.id === useProjects.getState().activeProjectId),
    "activeProjectId must always point to an existing project after deletion",
  );
  // Deleting the very last remaining project creates a fresh fallback project
  for (const p of [...useProjects.getState().projects]) {
    useProjects.getState().deleteProject(p.id);
  }
  assert.equal(useProjects.getState().projects.length, 1);
  assert.equal(useProjects.getState().projects[0]!.id, useProjects.getState().activeProjectId);

  console.log("ALL_CREW_ORCHESTRATOR_CHECKS_PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
